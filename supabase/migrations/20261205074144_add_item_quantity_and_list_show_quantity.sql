ALTER TABLE "public"."items"
  ADD COLUMN "quantity" numeric;

ALTER TABLE "public"."lists"
  ADD COLUMN "show_quantity" boolean NOT NULL DEFAULT false;
