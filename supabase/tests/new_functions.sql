-- Rolled-back check of admin_user_history / admin_directory / update_donation / ngo_available_donations / public_impact.
-- Run in the Supabase SQL editor. It always ends with an exception so nothing is saved; read the TESTRESULT line.
-- Replace the UUIDs with a donor, another donor, an NGO, a volunteer and an admin from your own project.
do $$
declare res text := ''; did uuid; j jsonb;
  own_donor text := '{"sub":"DONOR_UUID","role":"authenticated"}';
  other_donor text := '{"sub":"OTHER_DONOR_UUID","role":"authenticated"}';
  ngo text := '{"sub":"NGO_UUID","role":"authenticated"}';
  vol text := '{"sub":"VOLUNTEER_UUID","role":"authenticated"}';
  adm text := '{"sub":"ADMIN_UUID","role":"authenticated"}';
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', own_donor, true);
  did := public.create_donation(jsonb_build_object('food','ZZTEST','category','Cooked meals','diet','Vegetarian','quantity',10,'unit','boxes','prepared_at',now(),'storage','ambient','collection_deadline',now()+interval '5 hours','confirmed',true));
  perform public.update_donation(jsonb_build_object('id',did,'food','ZZTEST2','category','Cooked meals','diet','Vegetarian','quantity',12,'unit','boxes','prepared_at',now(),'storage','ambient','collection_deadline',now()+interval '6 hours'));
  res := res || format('owner edit ok (qty %s); ', (select d.quantity from public.donations d where d.id = did));
  perform set_config('request.jwt.claims', other_donor, true);
  begin perform public.update_donation(jsonb_build_object('id',did,'food','HACK','category','Cooked meals','diet','Vegetarian','quantity',1,'prepared_at',now(),'storage','ambient','collection_deadline',now()+interval '6 hours')); res := res || 'OTHER DONOR EDIT ALLOWED (BAD); ';
  exception when others then res := res || 'other donor blocked; '; end;
  perform set_config('request.jwt.claims', ngo, true);
  j := public.ngo_available_donations(); res := res || format('ngo sees %s available; ', jsonb_array_length(j));
  perform set_config('request.jwt.claims', vol, true);
  begin perform public.admin_directory(); res := res || 'VOLUNTEER ADMIN ALLOWED (BAD); '; exception when others then res := res || 'non-admin blocked; '; end;
  perform set_config('request.jwt.claims', adm, true);
  res := res || format('admin directory donations=%s; ', jsonb_array_length(public.admin_directory()->'donations'));
  reset role; set local role anon;
  begin res := res || format('anon impact=%s; ', public.public_impact()->>'portions_delivered'); exception when others then res := res || 'anon impact failed; '; end;
  begin perform public.admin_directory(); res := res || 'ANON ADMIN ALLOWED (BAD); '; exception when others then res := res || 'anon admin blocked; '; end;
  reset role;
  raise exception 'TESTRESULT %', res;
end $$;
