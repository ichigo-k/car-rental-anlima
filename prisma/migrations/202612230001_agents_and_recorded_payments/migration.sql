-- Agent partners and payments recorded by staff.
ALTER TABLE "User" ADD COLUMN "agentPercent" INTEGER;
ALTER TABLE "User" ADD COLUMN "agentTermsVersion" TEXT;
ALTER TABLE "User" ADD COLUMN "agentTermsAcceptedAt" TIMESTAMP(3);

ALTER TABLE "Booking" ADD COLUMN "agentPercent" INTEGER;
ALTER TABLE "Booking" ADD COLUMN "createdBy" TEXT;

ALTER TABLE "Payment" ADD COLUMN "method" TEXT;
ALTER TABLE "Payment" ADD COLUMN "note" TEXT;
ALTER TABLE "Payment" ADD COLUMN "recordedBy" TEXT;
