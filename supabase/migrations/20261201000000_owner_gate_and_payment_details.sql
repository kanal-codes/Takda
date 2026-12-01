-- Step 4 of the site redesign (docs/Takda_Site_Needs.md, D10 and D11).

-- D10. Venues are created only by the server route after an owner check.
-- The original policy let any signed-in user insert a venue straight through
-- the Data API with the publishable key, which would bypass that check once
-- customers can register. The server uses the service role, which is not
-- affected by either change.
drop policy if exists businesses_create on businesses;
revoke insert on businesses from authenticated;

-- D11. Where customers send payment. Not exposed publicly: anon has no
-- privileges on businesses, and the public routes select named columns only.
-- Owners and staff can read it (staff verify payments); writes go through the
-- owner-only API route.
alter table businesses
  add column payment_methods jsonb not null default '[]'::jsonb
    check (jsonb_typeof(payment_methods) = 'array' and jsonb_array_length(payment_methods) <= 5),
  add column payment_notes text
    check (payment_notes is null or char_length(payment_notes) <= 500);
