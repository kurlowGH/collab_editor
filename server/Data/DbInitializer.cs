using Microsoft.EntityFrameworkCore;

namespace Server.Data;

public static class DbInitializer
{
    public static void Initialize(AppDbContext db)
    {
        db.Database.EnsureCreated();

        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "DocumentMembers" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_DocumentMembers" PRIMARY KEY AUTOINCREMENT,
                "DocumentId" INTEGER NOT NULL,
                "UserId" INTEGER NOT NULL,
                "Role" INTEGER NOT NULL,
                "CreatedAt" TEXT NOT NULL,
                CONSTRAINT "FK_DocumentMembers_Documents_DocumentId" FOREIGN KEY ("DocumentId") REFERENCES "Documents" ("Id") ON DELETE CASCADE,
                CONSTRAINT "FK_DocumentMembers_Users_UserId" FOREIGN KEY ("UserId") REFERENCES "Users" ("Id") ON DELETE CASCADE
            )
            """);

        db.Database.ExecuteSqlRaw("""
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_DocumentMembers_DocumentId_UserId" ON "DocumentMembers" ("DocumentId", "UserId")
            """);

        try
        {
            db.Database.ExecuteSqlRaw("""
                ALTER TABLE "DocumentMembers" ADD COLUMN "IsBanned" INTEGER NOT NULL DEFAULT 0
                """);
        }
        catch (Exception)
        {
        }

        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "DocumentUpdates" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_DocumentUpdates" PRIMARY KEY AUTOINCREMENT,
                "DocumentId" INTEGER NOT NULL,
                "Data" BLOB NOT NULL,
                "CreatedAt" TEXT NOT NULL,
                CONSTRAINT "FK_DocumentUpdates_Documents_DocumentId" FOREIGN KEY ("DocumentId") REFERENCES "Documents" ("Id") ON DELETE CASCADE
            )
            """);

        db.Database.ExecuteSqlRaw("""
            CREATE INDEX IF NOT EXISTS "IX_DocumentUpdates_DocumentId" ON "DocumentUpdates" ("DocumentId")
            """);

        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "DocumentVersions" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_DocumentVersions" PRIMARY KEY AUTOINCREMENT,
                "DocumentId" INTEGER NOT NULL,
                "Title" TEXT NOT NULL,
                "Content" TEXT NOT NULL,
                "Label" TEXT NOT NULL,
                "CreatedByUserId" INTEGER NULL,
                "CreatedAt" TEXT NOT NULL,
                CONSTRAINT "FK_DocumentVersions_Documents_DocumentId" FOREIGN KEY ("DocumentId") REFERENCES "Documents" ("Id") ON DELETE CASCADE,
                CONSTRAINT "FK_DocumentVersions_Users_CreatedByUserId" FOREIGN KEY ("CreatedByUserId") REFERENCES "Users" ("Id") ON DELETE SET NULL
            )
            """);

        db.Database.ExecuteSqlRaw("""
            CREATE INDEX IF NOT EXISTS "IX_DocumentVersions_DocumentId" ON "DocumentVersions" ("DocumentId")
            """);
    }
}
