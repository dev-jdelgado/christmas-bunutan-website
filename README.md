# Christmas Bunutan

## Community wishlist update

The Wishlists tab is public to anyone with the event link. Participants select a name to add or remove gift names from that participant's list, and everyone can view every participant's wishlist.

**Privacy limitation:** name selection is not identity verification. Anyone with the event link can select another participant's name and edit that person's wishlist. Do not use this setup for sensitive information.

### Deploying the wishlist feature

1. Keep your existing `.env` file and Supabase project.
2. Run `npm install` and `npm run build`.
3. Apply the additive migration with `npx supabase db push --remote`.
4. Deploy the updated Edge Function with `npx supabase functions deploy bunutan-api --no-verify-jwt`.
5. Commit and push the frontend changes to GitHub so Vercel can deploy them.

The migration `202612120002_bunutan_wishlist.sql` creates the wishlist table. The new migration `202612120003_bunutan_wishlist_shop_links.sql` adds an optional URL column. Neither migration resets or recreates existing events, participants, assignments, or wishlist gift names. `supabase db push --remote` applies only migrations that are not yet recorded as applied.

## Optional online shop links

Participants can optionally add an HTTP(S) product or online shop URL alongside each gift name. The public Wishlists tab displays a **View online shop** link that opens in a new browser tab. Participants can add, edit, or remove a link on an existing gift item without deleting the gift name.

This is an additive migration: `202612120003_bunutan_wishlist_shop_links.sql` adds a nullable `online_shop_url` column to the existing wishlist table. It does not alter events, participants, assignments, or existing wishlist gift names.
