-- Add the public "Other" payment option. USD stays in the enum for historical
-- orders; new orders are recorded as OTHER.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'OTHER';
