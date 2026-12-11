using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;

namespace DentalClinic.Backend;

/// <summary>
/// SQLite persistence layer for Dental Clinic Dharmapuri (`clinic.db`).
/// Compatible 1:1 with the existing SQLite schema used by the Next.js frontend.
/// </summary>
public sealed class ClinicDb
{
    public string DbPath { get; }
    private readonly string _connectionString;

    public ClinicDb(string? dbPath = null)
    {
        DbPath = string.IsNullOrWhiteSpace(dbPath)
            ? Path.Combine(AppContext.BaseDirectory, "clinic.db")
            : Path.GetFullPath(dbPath);

        // When running via `dotnet run` inside `backend/`, prefer `backend/clinic.db`
        var projectDb = Path.Combine(Directory.GetCurrentDirectory(), "clinic.db");
        if (string.IsNullOrWhiteSpace(dbPath) && File.Exists(projectDb))
        {
            DbPath = projectDb;
        }
        else if (string.IsNullOrWhiteSpace(dbPath))
        {
            DbPath = projectDb;
        }

        var parentDir = Path.GetDirectoryName(DbPath);
        if (!string.IsNullOrWhiteSpace(parentDir))
        {
            try
            {
                Directory.CreateDirectory(parentDir);
            }
            catch
            {
                DbPath = Path.Combine(Path.GetTempPath(), "clinic.db");
            }
        }

        _connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = DbPath,
            Mode = SqliteOpenMode.ReadWriteCreate,
            Cache = SqliteCacheMode.Shared
        }.ToString();

        InitializeSchema();
    }

    private SqliteConnection OpenConnection()
    {
        var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var pragma = conn.CreateCommand();
        pragma.CommandText = "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;";
        pragma.ExecuteNonQuery();
        return conn;
    }

    private void InitializeSchema()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS patients (
              patientId TEXT PRIMARY KEY,
              phoneKey TEXT UNIQUE NOT NULL,
              fullName TEXT NOT NULL,
              phone TEXT NOT NULL,
              email TEXT,
              age INTEGER,
              gender TEXT,
              bloodGroup TEXT,
              address TEXT,
              medicalAlerts TEXT DEFAULT '[]',
              notes TEXT,
              createdAt TEXT NOT NULL,
              updatedAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS appointments (
              id TEXT PRIMARY KEY,
              referenceId TEXT UNIQUE NOT NULL,
              patientId TEXT NOT NULL,
              fullName TEXT NOT NULL,
              phone TEXT NOT NULL,
              email TEXT,
              serviceId TEXT NOT NULL,
              serviceTitle TEXT NOT NULL,
              customIssue TEXT,
              category TEXT NOT NULL,
              basePrice INTEGER NOT NULL DEFAULT 500,
              currency TEXT NOT NULL DEFAULT 'INR',
              preferredDate TEXT,
              preferredTime TEXT DEFAULT 'flexible',
              patientType TEXT DEFAULT 'new',
              notes TEXT,
              status TEXT NOT NULL DEFAULT 'pending',
              confirmedDate TEXT,
              confirmedTime TEXT,
              visitedAt TEXT,
              lastReminderSentDate TEXT,
              billSentStatus TEXT,
              billSentAt TEXT,
              billSentTo TEXT,
              clinicNotes TEXT,
              assignedDoctor TEXT,
              assignedChair TEXT,
              diagnosis TEXT,
              medications TEXT,
              prescriptions TEXT DEFAULT '[]',
              prescriptionArchive TEXT DEFAULT '[]',
              revisitDate TEXT,
              revisitReason TEXT,
              treatmentFee INTEGER,
              amountPaid INTEGER,
              paymentStatus TEXT DEFAULT 'unpaid',
              paymentMethod TEXT,
              payments TEXT DEFAULT '[]',
              pharmacySales TEXT DEFAULT '[]',
              reports TEXT DEFAULT '[]',
              medicalAlerts TEXT DEFAULT '[]',
              dentalChart TEXT DEFAULT '{}',
              caseHistory TEXT DEFAULT '[]',
              calendlyUrl TEXT,
              bookingSource TEXT DEFAULT 'walk-in',
              createdAt TEXT NOT NULL,
              updatedAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS doctor_availability (
              date TEXT PRIMARY KEY,
              doctorName TEXT NOT NULL DEFAULT 'All Doctors',
              status TEXT NOT NULL DEFAULT 'present',
              startTime TEXT,
              endTime TEXT,
              alertNote TEXT,
              calendlyEventUrl TEXT,
              updatedAt TEXT NOT NULL
            );
            """;
        cmd.ExecuteNonQuery();

        string[] migrations =
        [
            "ALTER TABLE appointments ADD COLUMN pharmacySales TEXT DEFAULT '[]'",
            "ALTER TABLE appointments ADD COLUMN prescriptionArchive TEXT DEFAULT '[]'",
            "ALTER TABLE appointments ADD COLUMN visitedAt TEXT",
            "ALTER TABLE appointments ADD COLUMN lastReminderSentDate TEXT",
            "ALTER TABLE appointments ADD COLUMN billSentStatus TEXT",
            "ALTER TABLE appointments ADD COLUMN billSentAt TEXT",
            "ALTER TABLE appointments ADD COLUMN billSentTo TEXT",
            "ALTER TABLE appointments ADD COLUMN reports TEXT DEFAULT '[]'",
            "ALTER TABLE appointments ADD COLUMN bookingSource TEXT DEFAULT 'walk-in'"
        ];

        foreach (var sql in migrations)
        {
            try
            {
                using var m = conn.CreateCommand();
                m.CommandText = sql;
                m.ExecuteNonQuery();
            }
            catch
            {
                // Column already exists
            }
        }
    }

    public static string NormalizePhoneKey(string? phone)
    {
        var raw = (phone ?? "").Trim();
        var digits = Regex.Replace(raw, @"\D", "");
        if (digits.Length >= 10) return digits[^10..];
        return digits.Length > 0 ? digits : raw.ToLowerInvariant();
    }

    private static int ParsePatientIdNum(string? patientId)
    {
        var m = Regex.Match((patientId ?? "").Trim(), @"^PT-(\d+)$", RegexOptions.IgnoreCase);
        return m.Success && int.TryParse(m.Groups[1].Value, out var n) ? n : int.MaxValue;
    }

    private static JsonNode SafeParseJson(string? raw, string fallbackJson)
    {
        if (!string.IsNullOrWhiteSpace(raw))
        {
            try
            {
                var parsed = JsonNode.Parse(raw);
                if (parsed is not null) return parsed;
            }
            catch { }
        }
        return JsonNode.Parse(fallbackJson)!;
    }

    private static string? GetNullableString(SqliteDataReader r, string col)
    {
        var idx = r.GetOrdinal(col);
        if (r.IsDBNull(idx)) return null;
        var v = r.GetString(idx);
        return string.IsNullOrEmpty(v) ? null : v;
    }

    private static int? GetNullableInt(SqliteDataReader r, string col)
    {
        var idx = r.GetOrdinal(col);
        return r.IsDBNull(idx) ? null : r.GetInt32(idx);
    }

    private static string GetNextPatientId(SqliteConnection conn)
    {
        int max = 0;
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT patientId FROM patients UNION ALL SELECT patientId FROM appointments";
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            var id = reader.IsDBNull(0) ? "" : reader.GetString(0);
            var m = Regex.Match(id, @"^PT-(\d+)$", RegexOptions.IgnoreCase);
            if (m.Success && int.TryParse(m.Groups[1].Value, out var n) && n > max)
            {
                max = n;
            }
        }
        return $"PT-{(max + 1):D4}";
    }

    private static JsonObject HydratePatient(SqliteDataReader r)
    {
        var obj = new JsonObject
        {
            ["patientId"] = r.GetString(r.GetOrdinal("patientId")),
            ["phoneKey"] = r.GetString(r.GetOrdinal("phoneKey")),
            ["fullName"] = r.GetString(r.GetOrdinal("fullName")),
            ["phone"] = r.GetString(r.GetOrdinal("phone")),
            ["medicalAlerts"] = SafeParseJson(GetNullableString(r, "medicalAlerts"), "[]"),
            ["createdAt"] = r.GetString(r.GetOrdinal("createdAt")),
            ["updatedAt"] = r.GetString(r.GetOrdinal("updatedAt"))
        };

        var email = GetNullableString(r, "email");
        if (email is not null) obj["email"] = email;
        var age = GetNullableInt(r, "age");
        if (age.HasValue) obj["age"] = age.Value;
        var gender = GetNullableString(r, "gender");
        if (gender is not null) obj["gender"] = gender;
        var bloodGroup = GetNullableString(r, "bloodGroup");
        if (bloodGroup is not null) obj["bloodGroup"] = bloodGroup;
        var address = GetNullableString(r, "address");
        if (address is not null) obj["address"] = address;
        var notes = GetNullableString(r, "notes");
        if (notes is not null) obj["notes"] = notes;

        return obj;
    }

    private static JsonObject HydrateAppointment(SqliteDataReader r)
    {
        var obj = new JsonObject
        {
            ["id"] = r.GetString(r.GetOrdinal("id")),
            ["referenceId"] = r.GetString(r.GetOrdinal("referenceId")),
            ["patientId"] = r.GetString(r.GetOrdinal("patientId")),
            ["fullName"] = r.GetString(r.GetOrdinal("fullName")),
            ["phone"] = r.GetString(r.GetOrdinal("phone")),
            ["serviceId"] = r.GetString(r.GetOrdinal("serviceId")),
            ["serviceTitle"] = r.GetString(r.GetOrdinal("serviceTitle")),
            ["category"] = r.GetString(r.GetOrdinal("category")),
            ["basePrice"] = r.GetInt32(r.GetOrdinal("basePrice")),
            ["currency"] = r.GetString(r.GetOrdinal("currency")),
            ["preferredTime"] = GetNullableString(r, "preferredTime") ?? "flexible",
            ["patientType"] = GetNullableString(r, "patientType") ?? "new",
            ["status"] = r.GetString(r.GetOrdinal("status")),
            ["paymentStatus"] = GetNullableString(r, "paymentStatus") ?? "unpaid",
            ["calendlyUrl"] = GetNullableString(r, "calendlyUrl"),
            ["bookingSource"] = GetNullableString(r, "bookingSource") == "online" ? "online" : "walk-in",
            ["prescriptions"] = SafeParseJson(GetNullableString(r, "prescriptions"), "[]"),
            ["prescriptionArchive"] = SafeParseJson(GetNullableString(r, "prescriptionArchive"), "[]"),
            ["payments"] = SafeParseJson(GetNullableString(r, "payments"), "[]"),
            ["pharmacySales"] = SafeParseJson(GetNullableString(r, "pharmacySales"), "[]"),
            ["reports"] = SafeParseJson(GetNullableString(r, "reports"), "[]"),
            ["medicalAlerts"] = SafeParseJson(GetNullableString(r, "medicalAlerts"), "[]"),
            ["dentalChart"] = SafeParseJson(GetNullableString(r, "dentalChart"), "{}"),
            ["caseHistory"] = SafeParseJson(GetNullableString(r, "caseHistory"), "[]"),
            ["createdAt"] = r.GetString(r.GetOrdinal("createdAt")),
            ["updatedAt"] = r.GetString(r.GetOrdinal("updatedAt"))
        };

        void SetOptStr(string col)
        {
            var val = GetNullableString(r, col);
            if (val is not null) obj[col] = val;
        }

        SetOptStr("email");
        SetOptStr("customIssue");
        SetOptStr("preferredDate");
        SetOptStr("notes");
        SetOptStr("confirmedDate");
        SetOptStr("confirmedTime");
        SetOptStr("visitedAt");
        SetOptStr("lastReminderSentDate");
        SetOptStr("billSentStatus");
        SetOptStr("billSentAt");
        SetOptStr("billSentTo");
        SetOptStr("clinicNotes");
        SetOptStr("assignedDoctor");
        SetOptStr("assignedChair");
        SetOptStr("diagnosis");
        SetOptStr("medications");
        SetOptStr("revisitDate");
        SetOptStr("revisitReason");
        SetOptStr("paymentMethod");

        var treatmentFee = GetNullableInt(r, "treatmentFee");
        if (treatmentFee.HasValue) obj["treatmentFee"] = treatmentFee.Value;
        var amountPaid = GetNullableInt(r, "amountPaid");
        if (amountPaid.HasValue) obj["amountPaid"] = amountPaid.Value;

        return obj;
    }

    public (int Appointments, int Patients) GetHealthCounts()
    {
        using var conn = OpenConnection();
        using var c1 = conn.CreateCommand();
        c1.CommandText = "SELECT COUNT(*) FROM appointments";
        var appts = Convert.ToInt32(c1.ExecuteScalar());
        using var c2 = conn.CreateCommand();
        c2.CommandText = "SELECT COUNT(*) FROM patients";
        var pats = Convert.ToInt32(c2.ExecuteScalar());
        return (appts, pats);
    }

    public List<JsonObject> ListAllAppointments()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT * FROM appointments ORDER BY createdAt DESC";
        using var r = cmd.ExecuteReader();
        var list = new List<JsonObject>();
        while (r.Read()) list.Add(HydrateAppointment(r));
        return list;
    }

    private string UpsertPatientByPhone(SqliteConnection conn, string fullName, string phone, string? email, string? requestedPatientId)
    {
        var phoneKey = NormalizePhoneKey(phone);
        var now = DateTime.UtcNow.ToString("O");

        // 1. If a Returning Patient supplied an existing Patient ID, attach directly to their visit history
        if (!string.IsNullOrWhiteSpace(requestedPatientId))
        {
            using var byId = conn.CreateCommand();
            byId.CommandText = "SELECT patientId FROM patients WHERE UPPER(patientId) = UPPER(@id)";
            byId.Parameters.AddWithValue("@id", requestedPatientId.Trim());
            var matchedId = byId.ExecuteScalar() as string;
            if (!string.IsNullOrWhiteSpace(matchedId))
            {
                using var touch = conn.CreateCommand();
                touch.CommandText = "UPDATE patients SET email = COALESCE(@em, email), updatedAt = @now WHERE patientId = @id";
                touch.Parameters.AddWithValue("@em", (object?)email ?? DBNull.Value);
                touch.Parameters.AddWithValue("@now", now);
                touch.Parameters.AddWithValue("@id", matchedId);
                touch.ExecuteNonQuery();
                return matchedId;
            }
        }

        // 2. Otherwise match existing patient by normalized phone number
        using (var find = conn.CreateCommand())
        {
            find.CommandText = "SELECT patientId, fullName FROM patients WHERE phoneKey = @pk";
            find.Parameters.AddWithValue("@pk", phoneKey);
            using var r = find.ExecuteReader();
            if (r.Read())
            {
                var existingId = r.GetString(0);
                var existingName = r.GetString(1);
                r.Close();
                using var upd = conn.CreateCommand();
                upd.CommandText = "UPDATE patients SET fullName = @fn, email = COALESCE(@em, email), updatedAt = @now WHERE patientId = @id";
                upd.Parameters.AddWithValue("@fn", string.IsNullOrWhiteSpace(fullName) ? existingName : fullName);
                upd.Parameters.AddWithValue("@em", (object?)email ?? DBNull.Value);
                upd.Parameters.AddWithValue("@now", now);
                upd.Parameters.AddWithValue("@id", existingId);
                upd.ExecuteNonQuery();
                return existingId;
            }
        }

        var idInUse = false;
        if (!string.IsNullOrWhiteSpace(requestedPatientId))
        {
            using var chk = conn.CreateCommand();
            chk.CommandText = "SELECT 1 FROM patients WHERE patientId = @id";
            chk.Parameters.AddWithValue("@id", requestedPatientId);
            idInUse = chk.ExecuteScalar() is not null;
        }

        var assignedId = !string.IsNullOrWhiteSpace(requestedPatientId) && !idInUse
            ? requestedPatientId!
            : GetNextPatientId(conn);

        using var ins = conn.CreateCommand();
        ins.CommandText = """
            INSERT INTO patients (patientId, phoneKey, fullName, phone, email, medicalAlerts, createdAt, updatedAt)
            VALUES (@id, @pk, @fn, @ph, @em, '[]', @now, @now)
            """;
        ins.Parameters.AddWithValue("@id", assignedId);
        ins.Parameters.AddWithValue("@pk", phoneKey);
        ins.Parameters.AddWithValue("@fn", fullName);
        ins.Parameters.AddWithValue("@ph", phone);
        ins.Parameters.AddWithValue("@em", (object?)email ?? DBNull.Value);
        ins.Parameters.AddWithValue("@now", now);
        ins.ExecuteNonQuery();
        return assignedId;
    }

    private static string? Str(JsonObject obj, string key)
        => obj.TryGetPropertyValue(key, out var node) && node is not null ? node.ToString() : null;

    private static int? IntVal(JsonObject obj, string key)
    {
        if (!obj.TryGetPropertyValue(key, out var node) || node is null) return null;
        if (node is JsonValue jv && jv.TryGetValue<int>(out var i)) return i;
        return int.TryParse(node.ToString(), out var parsed) ? parsed : null;
    }

    private static string JsonStr(JsonObject obj, string key, string fallback)
        => obj.TryGetPropertyValue(key, out var node) && node is not null ? node.ToJsonString() : fallback;

    public JsonObject InsertOrReplaceAppointment(JsonObject record)
    {
        using var conn = OpenConnection();
        var fullName = Str(record, "fullName") ?? "";
        var phone = Str(record, "phone") ?? "";
        var email = Str(record, "email");
        var patientId = UpsertPatientByPhone(conn, fullName, phone, email, Str(record, "patientId"));

        var now = DateTime.UtcNow.ToString("O");
        var id = Str(record, "id") ?? Str(record, "referenceId") ?? $"DC-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
        var referenceId = Str(record, "referenceId") ?? id;

        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT OR REPLACE INTO appointments (
              id, referenceId, patientId, fullName, phone, email,
              serviceId, serviceTitle, customIssue, category, basePrice, currency,
              preferredDate, preferredTime, patientType, notes,
              status, confirmedDate, confirmedTime, visitedAt, lastReminderSentDate,
              billSentStatus, billSentAt, billSentTo, clinicNotes,
              assignedDoctor, assignedChair, diagnosis, medications, prescriptions, prescriptionArchive,
              revisitDate, revisitReason, treatmentFee, amountPaid,
              paymentStatus, paymentMethod, payments, pharmacySales, reports, medicalAlerts, dentalChart,
              caseHistory, calendlyUrl, bookingSource, createdAt, updatedAt
            ) VALUES (
              @id, @referenceId, @patientId, @fullName, @phone, @email,
              @serviceId, @serviceTitle, @customIssue, @category, @basePrice, @currency,
              @preferredDate, @preferredTime, @patientType, @notes,
              @status, @confirmedDate, @confirmedTime, @visitedAt, @lastReminderSentDate,
              @billSentStatus, @billSentAt, @billSentTo, @clinicNotes,
              @assignedDoctor, @assignedChair, @diagnosis, @medications, @prescriptions, @prescriptionArchive,
              @revisitDate, @revisitReason, @treatmentFee, @amountPaid,
              @paymentStatus, @paymentMethod, @payments, @pharmacySales, @reports, @medicalAlerts, @dentalChart,
              @caseHistory, @calendlyUrl, @bookingSource, @createdAt, @updatedAt
            )
            """;

        void Add(string name, object? value) => cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);

        Add("@id", id);
        Add("@referenceId", referenceId);
        Add("@patientId", patientId);
        Add("@fullName", fullName);
        Add("@phone", phone);
        Add("@email", email);
        Add("@serviceId", Str(record, "serviceId") ?? "exam-cleaning");
        Add("@serviceTitle", Str(record, "serviceTitle") ?? "Dental Consultation");
        Add("@customIssue", Str(record, "customIssue"));
        Add("@category", Str(record, "category") ?? "preventive");
        Add("@basePrice", IntVal(record, "basePrice") ?? 500);
        Add("@currency", Str(record, "currency") ?? "INR");
        Add("@preferredDate", Str(record, "preferredDate"));
        Add("@preferredTime", Str(record, "preferredTime") ?? "flexible");
        Add("@patientType", Str(record, "patientType") ?? "new");
        Add("@notes", Str(record, "notes"));
        Add("@status", Str(record, "status") ?? "pending");
        Add("@confirmedDate", Str(record, "confirmedDate"));
        Add("@confirmedTime", Str(record, "confirmedTime"));
        Add("@visitedAt", Str(record, "visitedAt"));
        Add("@lastReminderSentDate", Str(record, "lastReminderSentDate"));
        Add("@billSentStatus", Str(record, "billSentStatus"));
        Add("@billSentAt", Str(record, "billSentAt"));
        Add("@billSentTo", Str(record, "billSentTo"));
        Add("@clinicNotes", Str(record, "clinicNotes"));
        Add("@assignedDoctor", Str(record, "assignedDoctor"));
        Add("@assignedChair", Str(record, "assignedChair"));
        Add("@diagnosis", Str(record, "diagnosis"));
        Add("@medications", Str(record, "medications"));
        Add("@prescriptions", JsonStr(record, "prescriptions", "[]"));
        Add("@prescriptionArchive", JsonStr(record, "prescriptionArchive", "[]"));
        Add("@revisitDate", Str(record, "revisitDate"));
        Add("@revisitReason", Str(record, "revisitReason"));
        Add("@treatmentFee", IntVal(record, "treatmentFee"));
        Add("@amountPaid", IntVal(record, "amountPaid"));
        Add("@paymentStatus", Str(record, "paymentStatus") ?? "unpaid");
        Add("@paymentMethod", Str(record, "paymentMethod"));
        Add("@payments", JsonStr(record, "payments", "[]"));
        Add("@pharmacySales", JsonStr(record, "pharmacySales", "[]"));
        Add("@reports", JsonStr(record, "reports", "[]"));
        Add("@medicalAlerts", JsonStr(record, "medicalAlerts", "[]"));
        Add("@dentalChart", JsonStr(record, "dentalChart", "{}"));
        Add("@caseHistory", JsonStr(record, "caseHistory", "[]"));
        Add("@calendlyUrl", Str(record, "calendlyUrl"));
        Add("@bookingSource", Str(record, "bookingSource") == "online" ? "online" : "walk-in");
        Add("@createdAt", Str(record, "createdAt") ?? now);
        Add("@updatedAt", Str(record, "updatedAt") ?? now);

        cmd.ExecuteNonQuery();

        using var fetch = conn.CreateCommand();
        fetch.CommandText = "SELECT * FROM appointments WHERE id = @id";
        fetch.Parameters.AddWithValue("@id", id);
        using var r = fetch.ExecuteReader();
        r.Read();
        return HydrateAppointment(r);
    }

    public JsonObject? PatchAppointment(string id, JsonObject patch)
    {
        using var conn = OpenConnection();
        JsonObject? current = null;
        using (var find = conn.CreateCommand())
        {
            find.CommandText = "SELECT * FROM appointments WHERE id = @id OR referenceId = @id";
            find.Parameters.AddWithValue("@id", id);
            using var r = find.ExecuteReader();
            if (r.Read()) current = HydrateAppointment(r);
        }

        if (current is null) return null;

        foreach (var kv in patch)
        {
            current[kv.Key] = kv.Value?.DeepClone();
        }
        current["updatedAt"] = DateTime.UtcNow.ToString("O");
        return InsertOrReplaceAppointment(current);
    }

    public List<JsonObject> ListAllPatients()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT * FROM patients";
        using var r = cmd.ExecuteReader();
        var list = new List<JsonObject>();
        while (r.Read()) list.Add(HydratePatient(r));
        list.Sort((a, b) => ParsePatientIdNum(Str(a, "patientId")).CompareTo(ParsePatientIdNum(Str(b, "patientId"))));
        return list;
    }

    public (JsonObject? Patient, string? ConflictError) CreatePatient(JsonObject body)
    {
        var fullName = (Str(body, "fullName") ?? "").Trim();
        var phone = (Str(body, "phone") ?? "").Trim();
        var phoneKey = NormalizePhoneKey(phone);

        using var conn = OpenConnection();
        using (var dup = conn.CreateCommand())
        {
            dup.CommandText = "SELECT patientId, fullName FROM patients WHERE phoneKey = @pk";
            dup.Parameters.AddWithValue("@pk", phoneKey);
            using var dr = dup.ExecuteReader();
            if (dr.Read())
            {
                return (null, $"Patient already exists ({dr.GetString(0)} — {dr.GetString(1)}).");
            }
        }

        var patientId = GetNextPatientId(conn);
        var now = DateTime.UtcNow.ToString("O");

        using var ins = conn.CreateCommand();
        ins.CommandText = """
            INSERT INTO patients (patientId, phoneKey, fullName, phone, email, age, gender, bloodGroup, address, medicalAlerts, notes, createdAt, updatedAt)
            VALUES (@id, @pk, @fn, @ph, @em, @age, @gen, @bg, @addr, @alerts, @notes, @now, @now)
            """;
        ins.Parameters.AddWithValue("@id", patientId);
        ins.Parameters.AddWithValue("@pk", phoneKey);
        ins.Parameters.AddWithValue("@fn", fullName);
        ins.Parameters.AddWithValue("@ph", phone);
        ins.Parameters.AddWithValue("@em", (object?)Str(body, "email") ?? DBNull.Value);
        ins.Parameters.AddWithValue("@age", (object?)IntVal(body, "age") ?? DBNull.Value);
        ins.Parameters.AddWithValue("@gen", (object?)Str(body, "gender") ?? DBNull.Value);
        ins.Parameters.AddWithValue("@bg", (object?)Str(body, "bloodGroup") ?? DBNull.Value);
        ins.Parameters.AddWithValue("@addr", (object?)Str(body, "address") ?? DBNull.Value);
        ins.Parameters.AddWithValue("@alerts", JsonStr(body, "medicalAlerts", "[]"));
        ins.Parameters.AddWithValue("@notes", (object?)Str(body, "notes") ?? DBNull.Value);
        ins.Parameters.AddWithValue("@now", now);
        ins.ExecuteNonQuery();

        using var fetch = conn.CreateCommand();
        fetch.CommandText = "SELECT * FROM patients WHERE patientId = @id";
        fetch.Parameters.AddWithValue("@id", patientId);
        using var r = fetch.ExecuteReader();
        r.Read();
        return (HydratePatient(r), null);
    }

    public JsonObject? UpdatePatient(string patientId, JsonObject body)
    {
        using var conn = OpenConnection();
        JsonObject? existing = null;
        using (var find = conn.CreateCommand())
        {
            find.CommandText = "SELECT * FROM patients WHERE patientId = @id";
            find.Parameters.AddWithValue("@id", patientId);
            using var r = find.ExecuteReader();
            if (r.Read()) existing = HydratePatient(r);
        }
        if (existing is null) return null;

        var nextName = body.ContainsKey("fullName") ? (Str(body, "fullName") ?? "").Trim() : (Str(existing, "fullName") ?? "");
        var nextPhone = body.ContainsKey("phone") ? (Str(body, "phone") ?? "").Trim() : (Str(existing, "phone") ?? "");
        var nextEmail = body.ContainsKey("email") ? Str(body, "email") : Str(existing, "email");
        var nextAlerts = body.ContainsKey("medicalAlerts")
            ? JsonStr(body, "medicalAlerts", "[]")
            : JsonStr(existing, "medicalAlerts", "[]");
        var now = DateTime.UtcNow.ToString("O");

        using (var upd = conn.CreateCommand())
        {
            upd.CommandText = """
                UPDATE patients SET
                  fullName = @fn, phone = @ph, phoneKey = @pk, email = @em,
                  age = @age, gender = @gen, bloodGroup = @bg, address = @addr,
                  medicalAlerts = @alerts, notes = @notes, updatedAt = @now
                WHERE patientId = @id
                """;
            upd.Parameters.AddWithValue("@fn", nextName);
            upd.Parameters.AddWithValue("@ph", nextPhone);
            upd.Parameters.AddWithValue("@pk", NormalizePhoneKey(nextPhone));
            upd.Parameters.AddWithValue("@em", (object?)nextEmail ?? DBNull.Value);
            upd.Parameters.AddWithValue("@age", (object?)(body.ContainsKey("age") ? IntVal(body, "age") : IntVal(existing, "age")) ?? DBNull.Value);
            upd.Parameters.AddWithValue("@gen", (object?)(body.ContainsKey("gender") ? Str(body, "gender") : Str(existing, "gender")) ?? DBNull.Value);
            upd.Parameters.AddWithValue("@bg", (object?)(body.ContainsKey("bloodGroup") ? Str(body, "bloodGroup") : Str(existing, "bloodGroup")) ?? DBNull.Value);
            upd.Parameters.AddWithValue("@addr", (object?)(body.ContainsKey("address") ? Str(body, "address") : Str(existing, "address")) ?? DBNull.Value);
            upd.Parameters.AddWithValue("@alerts", nextAlerts);
            upd.Parameters.AddWithValue("@notes", (object?)(body.ContainsKey("notes") ? Str(body, "notes") : Str(existing, "notes")) ?? DBNull.Value);
            upd.Parameters.AddWithValue("@now", now);
            upd.Parameters.AddWithValue("@id", patientId);
            upd.ExecuteNonQuery();
        }

        // Propagate patient profile updates to linked appointments across Reception, Doctor & Pharmacy
        using (var prop = conn.CreateCommand())
        {
            prop.CommandText = """
                UPDATE appointments SET
                  fullName = @fn, phone = @ph, email = @em, medicalAlerts = @alerts, updatedAt = @now
                WHERE patientId = @id
                """;
            prop.Parameters.AddWithValue("@fn", nextName);
            prop.Parameters.AddWithValue("@ph", nextPhone);
            prop.Parameters.AddWithValue("@em", (object?)nextEmail ?? DBNull.Value);
            prop.Parameters.AddWithValue("@alerts", nextAlerts);
            prop.Parameters.AddWithValue("@now", now);
            prop.Parameters.AddWithValue("@id", patientId);
            prop.ExecuteNonQuery();
        }

        using var fetch = conn.CreateCommand();
        fetch.CommandText = "SELECT * FROM patients WHERE patientId = @id";
        fetch.Parameters.AddWithValue("@id", patientId);
        using var fr = fetch.ExecuteReader();
        fr.Read();
        return HydratePatient(fr);
    }

    public (bool Found, int DeletedAppointments) DeletePatientCascade(string patientId)
    {
        using var conn = OpenConnection();
        using var d1 = conn.CreateCommand();
        d1.CommandText = "DELETE FROM patients WHERE patientId = @id";
        d1.Parameters.AddWithValue("@id", patientId);
        var patDeleted = d1.ExecuteNonQuery();

        using var d2 = conn.CreateCommand();
        d2.CommandText = "DELETE FROM appointments WHERE patientId = @id";
        d2.Parameters.AddWithValue("@id", patientId);
        var apptDeleted = d2.ExecuteNonQuery();

        return (patDeleted > 0 || apptDeleted > 0, apptDeleted);
    }

    public List<JsonObject> ListDoctorAvailability()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT * FROM doctor_availability ORDER BY date ASC";
        using var r = cmd.ExecuteReader();
        var list = new List<JsonObject>();
        while (r.Read()) list.Add(HydrateAvailability(r));
        return list;
    }

    private static JsonObject HydrateAvailability(SqliteDataReader r)
    {
        var obj = new JsonObject
        {
            ["date"] = r.GetString(r.GetOrdinal("date")),
            ["doctorName"] = GetNullableString(r, "doctorName") ?? "All Doctors",
            ["status"] = GetNullableString(r, "status") ?? "present",
            ["updatedAt"] = r.GetString(r.GetOrdinal("updatedAt"))
        };
        var st = GetNullableString(r, "startTime");
        if (st is not null) obj["startTime"] = st;
        var et = GetNullableString(r, "endTime");
        if (et is not null) obj["endTime"] = et;
        var note = GetNullableString(r, "alertNote");
        if (note is not null) obj["alertNote"] = note;
        var cal = GetNullableString(r, "calendlyEventUrl");
        if (cal is not null) obj["calendlyEventUrl"] = cal;
        return obj;
    }

    public JsonObject UpsertDoctorAvailability(string date, JsonObject body)
    {
        using var conn = OpenConnection();
        var now = DateTime.UtcNow.ToString("O");
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO doctor_availability (date, doctorName, status, startTime, endTime, alertNote, calendlyEventUrl, updatedAt)
            VALUES (@date, @doc, @status, @st, @et, @note, @cal, @now)
            ON CONFLICT(date) DO UPDATE SET
              doctorName = excluded.doctorName,
              status = excluded.status,
              startTime = excluded.startTime,
              endTime = excluded.endTime,
              alertNote = excluded.alertNote,
              calendlyEventUrl = excluded.calendlyEventUrl,
              updatedAt = excluded.updatedAt
            """;
        cmd.Parameters.AddWithValue("@date", date);
        cmd.Parameters.AddWithValue("@doc", Str(body, "doctorName") ?? "All Doctors");
        cmd.Parameters.AddWithValue("@status", Str(body, "status") ?? "present");
        cmd.Parameters.AddWithValue("@st", (object?)Str(body, "startTime") ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@et", (object?)Str(body, "endTime") ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@note", (object?)Str(body, "alertNote") ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@cal", (object?)Str(body, "calendlyEventUrl") ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@now", now);
        cmd.ExecuteNonQuery();

        using var fetch = conn.CreateCommand();
        fetch.CommandText = "SELECT * FROM doctor_availability WHERE date = @date";
        fetch.Parameters.AddWithValue("@date", date);
        using var r = fetch.ExecuteReader();
        r.Read();
        return HydrateAvailability(r);
    }

    public bool DeleteDoctorAvailability(string date)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM doctor_availability WHERE date = @date";
        cmd.Parameters.AddWithValue("@date", date);
        return cmd.ExecuteNonQuery() > 0;
    }
}
