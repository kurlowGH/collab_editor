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
    }
}
