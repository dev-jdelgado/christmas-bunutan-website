-- Add an optional online shop URL to existing wishlist items.
-- Existing wishlist entries and all Bunutan data remain unchanged.

ALTER TABLE public.bunutan_wishlist_items
  ADD COLUMN IF NOT EXISTS online_shop_url text;

COMMENT ON COLUMN public.bunutan_wishlist_items.online_shop_url IS
  'Optional HTTP(S) product or online shop URL displayed as a clickable link in the public wishlist.';

NOTIFY pgrst, 'reload schema';
