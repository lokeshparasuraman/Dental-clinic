# Multi-stage production Dockerfile for C# ASP.NET Core 8.0 Backend
# Ready for Render, Railway, Azure Container Apps, or any Docker host.

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY DentalClinic.Backend.csproj ./
RUN dotnet restore
COPY . ./
RUN dotnet publish DentalClinic.Backend.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish ./
# Include existing SQLite DB if present; mount a persistent volume at /data in production
ENV PORT=4000
EXPOSE 4000
ENTRYPOINT ["dotnet", "DentalClinic.Backend.dll"]
