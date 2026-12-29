BEGIN;

--
-- ACTION CREATE TABLE
--
CREATE TABLE "wr_dispatch_room" (
    "id" bigserial PRIMARY KEY,
    "code" text NOT NULL,
    "payload" text NOT NULL,
    "expires" timestamp without time zone NOT NULL
);

-- Indexes
CREATE UNIQUE INDEX "wr_dispatch_room_code" ON "wr_dispatch_room" USING btree ("code");
CREATE INDEX "wr_dispatch_room_expiry" ON "wr_dispatch_room" USING btree ("expires");


--
-- MIGRATION VERSION FOR warmroute
--
INSERT INTO "serverpod_migrations" ("module", "version", "timestamp")
    VALUES ('warmroute', '20261229070625036-dispatch', now())
    ON CONFLICT ("module")
    DO UPDATE SET "version" = '20261229070625036-dispatch', "timestamp" = now();

--
-- MIGRATION VERSION FOR serverpod
--
INSERT INTO "serverpod_migrations" ("module", "version", "timestamp")
    VALUES ('serverpod', '20261016112037532', now())
    ON CONFLICT ("module")
    DO UPDATE SET "version" = '20261016112037532', "timestamp" = now();


COMMIT;
