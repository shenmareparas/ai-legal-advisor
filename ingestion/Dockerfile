FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /work
COPY ingestion/ ./
RUN dotnet publish -c Release -o /out

FROM mcr.microsoft.com/dotnet/runtime:10.0
WORKDIR /app
COPY --from=build /out/ ./
COPY src/main/resources/sources.json /app/sources.json
USER 10001
ENTRYPOINT ["dotnet", "Ingestion.dll"]
CMD ["/app/sources.json", "/tmp/snapshots"]
