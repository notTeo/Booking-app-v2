-- The token each refresh token replaced (hashed), so that one presented again
-- within seconds gets a new token instead of a logout. Additive: existing
-- sessions carry no previous token and keep working.
ALTER TABLE "RefreshToken" ADD COLUMN "previousToken" TEXT;

CREATE UNIQUE INDEX "RefreshToken_previousToken_key" ON "RefreshToken"("previousToken");
