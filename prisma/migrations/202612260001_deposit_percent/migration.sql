-- The refundable security deposit is a percentage of the rental amount.
ALTER TABLE "FeeSettings" ADD COLUMN "depositPercent" INTEGER NOT NULL DEFAULT 30;
