using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using DentalClinic.Backend;

var builder = WebApplication.CreateBuilder(args);

var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}
else
{
    builder.WebHost.UseUrls("http://localhost:4000");
}

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader());
});

var dbPath = Environment.GetEnvironmentVariable("CLINIC_DB_PATH");
var clinicDb = new ClinicDb(dbPath);
builder.Services.AddSingleton(clinicDb);

var app = builder.Build();
app.UseCors();

var apiKey = (Environment.GetEnvironmentVariable("API_KEY") ?? "").Trim();

// Optional API key middleware (protects all /api/* routes when API_KEY is set)
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Method.Equals("OPTIONS", StringComparison.OrdinalIgnoreCase) ||
        ctx.Request.Path.Equals("/health", StringComparison.OrdinalIgnoreCase) ||
        string.IsNullOrEmpty(apiKey))
    {
        await next();
        return;
    }

    var headerKey = ctx.Request.Headers["X-API-Key"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(headerKey))
    {
        var auth = ctx.Request.Headers.Authorization.FirstOrDefault() ?? "";
        headerKey = Regex.Replace(auth, @"^Bearer\s+", "", RegexOptions.IgnoreCase);
    }

    if (!string.Equals((headerKey ?? "").Trim(), apiKey, StringComparison.Ordinal))
    {
        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
        await ctx.Response.WriteAsJsonAsync(new { error = "Unauthorized: Invalid API key." });
        return;
    }

    await next();
});

static async Task<JsonObject?> ReadBodyAsync(HttpRequest req)
{
    try
    {
        var node = await JsonNode.ParseAsync(req.Body);
        return node as JsonObject;
    }
    catch
    {
        return null;
    }
}

// GET /health
app.MapGet("/health", (ClinicDb db) =>
{
    var (appointments, patients) = db.GetHealthCounts();
    return Results.Ok(new
    {
        ok = true,
        runtime = "dotnet-8",
        database = db.DbPath,
        appointments,
        patients
    });
});

// GET /api/appointments
app.MapGet("/api/appointments", (ClinicDb db) =>
    Results.Ok(new { appointments = db.ListAllAppointments() }));

// POST /api/appointments
app.MapPost("/api/appointments", async (HttpRequest req, ClinicDb db) =>
{
    var body = await ReadBodyAsync(req);
    if (body is null ||
        string.IsNullOrWhiteSpace(body["fullName"]?.ToString()) ||
        string.IsNullOrWhiteSpace(body["phone"]?.ToString()))
    {
        return Results.BadRequest(new { error = "fullName and phone are required." });
    }

    var created = db.InsertOrReplaceAppointment(body);
    return Results.Json(new { ok = true, appointment = created }, statusCode: StatusCodes.Status201Created);
});

// PATCH / PUT /api/appointments/{id}
async Task<IResult> HandlePatchAppointment(string id, HttpRequest req, ClinicDb db)
{
    var body = await ReadBodyAsync(req);
    if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

    var updated = db.PatchAppointment(id, body);
    if (updated is null) return Results.NotFound(new { error = "Appointment not found." });

    return Results.Ok(new { ok = true, appointment = updated });
}

app.MapPatch("/api/appointments/{id}", HandlePatchAppointment);
app.MapPut("/api/appointments/{id}", HandlePatchAppointment);

// GET /api/patients
app.MapGet("/api/patients", (ClinicDb db) =>
    Results.Ok(new { patients = db.ListAllPatients() }));

// POST /api/patients
app.MapPost("/api/patients", async (HttpRequest req, ClinicDb db) =>
{
    var body = await ReadBodyAsync(req);
    if (body is null ||
        string.IsNullOrWhiteSpace(body["fullName"]?.ToString()) ||
        string.IsNullOrWhiteSpace(body["phone"]?.ToString()))
    {
        return Results.BadRequest(new { error = "fullName and phone are required." });
    }

    var (patient, conflictError) = db.CreatePatient(body);
    if (conflictError is not null)
    {
        return Results.Conflict(new { error = conflictError });
    }

    return Results.Json(new { ok = true, patient }, statusCode: StatusCodes.Status201Created);
});

// PATCH /api/patients/{patientId}
app.MapPatch("/api/patients/{patientId}", async (string patientId, HttpRequest req, ClinicDb db) =>
{
    var body = await ReadBodyAsync(req);
    if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

    var updated = db.UpdatePatient(patientId, body);
    if (updated is null) return Results.NotFound(new { error = "Patient not found." });

    return Results.Ok(new { ok = true, patient = updated });
});

// DELETE /api/patients/{patientId} (cascades to linked appointments)
app.MapDelete("/api/patients/{patientId}", (string patientId, ClinicDb db) =>
{
    var (found, deletedAppointments) = db.DeletePatientCascade(patientId);
    if (!found) return Results.NotFound(new { error = "Patient not found." });

    return Results.Ok(new
    {
        ok = true,
        deletedId = patientId,
        deletedAppointments
    });
});

// GET /api/availability
app.MapGet("/api/availability", (ClinicDb db) =>
    Results.Ok(new { entries = db.ListDoctorAvailability() }));

// PUT / POST /api/availability/{date}
async Task<IResult> HandleUpsertAvailability(string date, HttpRequest req, ClinicDb db)
{
    if (!Regex.IsMatch(date, @"^\d{4}-\d{2}-\d{2}$"))
    {
        return Results.BadRequest(new { error = "Date must be YYYY-MM-DD." });
    }

    var body = await ReadBodyAsync(req) ?? new JsonObject();
    var saved = db.UpsertDoctorAvailability(date, body);
    return Results.Ok(new { ok = true, entry = saved });
}

app.MapPut("/api/availability/{date}", HandleUpsertAvailability);
app.MapPost("/api/availability/{date}", HandleUpsertAvailability);

// DELETE /api/availability/{date}
app.MapDelete("/api/availability/{date}", (string date, ClinicDb db) =>
{
    db.DeleteDoctorAvailability(date);
    return Results.Ok(new { ok = true, deletedDate = date });
});

Console.WriteLine($"Dental Clinic C# .NET 8 Backend running ({clinicDb.DbPath})");
app.Run();
