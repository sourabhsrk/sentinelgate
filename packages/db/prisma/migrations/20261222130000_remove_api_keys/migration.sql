-- Personal project: one API key in .env (SENTINELGATE_API_KEY) replaces the ApiKey table.
ALTER TABLE "RequestLog" DROP CONSTRAINT "RequestLog_apiKeyId_fkey";
ALTER TABLE "RequestLog" DROP COLUMN "apiKeyId";
DROP TABLE "ApiKey";
