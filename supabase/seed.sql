-- Local dev seed. Sign in with these emails using the "email me a link" option
-- (the link is printed in the Next.js server console when RESEND_API_KEY is unset).
do $$
declare
  alice uuid := '11111111-1111-1111-1111-111111111111';
  bob   uuid := '22222222-2222-2222-2222-222222222222';
  f_home uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  l_groc uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
  l_trip uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  l_priv uuid := 'bbbbbbbb-0000-0000-0000-000000000003';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  values
    ('00000000-0000-0000-0000-000000000000', alice, 'authenticated', 'authenticated', 'alice@example.com',
     crypt('password123', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
     '{"name":"Alice"}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', bob, 'authenticated', 'authenticated', 'bob@example.com',
     crypt('password123', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
     '{"name":"Bob"}', now(), now(), '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), u.id, u.id::text,
         jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
  from auth.users u where u.id in (alice, bob);

  insert into public.folders (id, owner_id, name, sort_key) values (f_home, alice, 'Home', 'a0');

  insert into public.lists (id, owner_id, folder_id, title, is_private, show_checkboxes, sort_key) values
    (l_groc, alice, f_home, 'Groceries', false, true,  'a0'),
    (l_trip, alice, null,   'Packing for Cape Town', false, true, 'a1'),
    (l_priv, alice, null,   'Gift ideas', true, false, 'a2');

  insert into public.items (id, list_id, text, checked, sort_key) values
    (gen_random_uuid(), l_groc, 'Oat milk', false, 'a0'),
    (gen_random_uuid(), l_groc, 'Sourdough', true,  'a1'),
    (gen_random_uuid(), l_groc, 'Lemons',    false, 'a2'),
    (gen_random_uuid(), l_trip, 'Passport',  true,  'a0'),
    (gen_random_uuid(), l_trip, 'Rain jacket', false, 'a1'),
    (gen_random_uuid(), l_priv, 'Ceramic mug set', false, 'a0'),
    (gen_random_uuid(), l_priv, 'Trail running socks', false, 'a1');

  -- Bob can edit Groceries
  insert into public.list_members (list_id, user_id, permission) values (l_groc, bob, 'edit');
end $$;
