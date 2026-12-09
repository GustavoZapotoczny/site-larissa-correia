alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.unblock','agenda.status','agenda.reschedule','agenda.blocks','patients.anonymize',
  'admin.access','admin.settings','admin.audit','admin.finance',
  'admin.plan.operations','admin.plan.clinical','admin.plan.documents','admin.plan.support','admin.plan.intelligence',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match',
  'patients.read','patients.write','patients.link','patients.history',
  'clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum',
  'documents.clinical','documents.attendance','documents.write','documents.finalize','documents.cancel',
  'procedures.write','plans.read','plans.write','budgets.read','budgets.write','budgets.decide','budgets.cancel',
  'finance.read','finance.receivables','finance.create','finance.receive','finance.pay',
  'finance.adjust','finance.reverse','finance.cancel','finance.manage',
  'controller.read','controller.classify','controller.reconcile','controller.close','controller.reopen','controller.export',
  'inventory.read','inventory.manage','inventory.purchase','inventory.receive','inventory.consume','inventory.adjust','inventory.payable'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change','controller.change','inventory.change'
));

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v18;
revoke all on function booking.admin_context_v18() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb := booking.admin_context_v18();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed := case scope->>'perfil'
    when 'administrador' then array['inventory.read','inventory.manage','inventory.purchase','inventory.receive',
      'inventory.consume','inventory.adjust','inventory.payable']
    when 'financeiro' then array['inventory.read','inventory.purchase','inventory.payable']
    when 'recepcao' then array['inventory.read','inventory.receive']
    when 'dentista' then array['inventory.read','inventory.consume']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

-- Quantities are stored in thousandths of the indicated unit and monetary amounts in cents.
create table booking.inventory_materials (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$'),
  barcode text unique check (barcode ~ '^[0-9]{4,32}$'),
  name text not null check (length(name) between 2 and 120),
  description text not null check (length(description)<=500),
  category text not null check (length(category) between 2 and 100),
  manufacturer text not null check (length(manufacturer) between 2 and 100),
  purchase_unit text not null check (length(purchase_unit) between 1 and 30),
  consumption_unit text not null check (length(consumption_unit) between 1 and 30),
  conversion bigint not null check (conversion between 1 and 1000000000),
  supplier_id uuid references booking.finance_catalog,
  minimum bigint not null check (minimum between 0 and 1000000000000),
  maximum bigint not null check (maximum between minimum and 1000000000000),
  location text not null check (length(location) between 1 and 120),
  tracks_lot boolean not null,
  tracks_expiry boolean not null,
  active boolean not null default true,
  check (not tracks_expiry or tracks_lot)
);
create table booking.inventory_lots (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references booking.inventory_materials,
  code text not null check (length(code) between 1 and 80),
  expires date check (isfinite(expires)),
  blocked boolean not null default false,
  unique(material_id,code),
  unique(material_id,id)
);
create table booking.inventory_orders (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references booking.finance_catalog,
  expected_on date not null check (isfinite(expected_on)),
  freight bigint not null check (freight between 0 and 1000000000000),
  total bigint not null check (total between 0 and 1000000000000),
  author uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.inventory_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references booking.inventory_orders,
  material_id uuid not null references booking.inventory_materials,
  purchase_quantity bigint not null check (purchase_quantity>0),
  quantity bigint not null check (quantity>0),
  unit_price bigint not null check (unit_price>=0),
  discount bigint not null check (discount>=0),
  freight bigint not null check (freight>=0),
  total bigint not null check (total>=0),
  unique(order_id,material_id)
);
create table booking.inventory_order_cancel (
  order_id uuid primary key references booking.inventory_orders,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  revision bigint generated always as identity unique,
  material_id uuid not null references booking.inventory_materials,
  lot_id uuid not null,
  kind text not null check (kind in ('purchase','return','consume','loss','discard','supplier-return','count-adjust','reverse')),
  quantity bigint not null check (quantity<>0 and abs(quantity)<=1000000000000),
  value bigint not null check (abs(value)<=1000000000000 and (value=0 or sign(value)=sign(quantity))),
  effective_on date not null check (isfinite(effective_on)),
  reason text not null check (length(reason) between 2 and 500),
  appointment_id uuid references booking.appointments,
  procedure_id uuid references booking.treatment_procedures,
  patient_id uuid references booking.patients,
  professional_id uuid references booking.professionals,
  center_id uuid references booking.controller_dimensions,
  direct_cost bigint not null default 0,
  reverses uuid unique references booking.inventory_movements,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  foreign key(material_id,lot_id) references booking.inventory_lots(material_id,id),
  check ((appointment_id is null)=(procedure_id is null)),
  check ((kind in ('reverse','return'))=(reverses is not null))
);
create index inventory_movements_material on booking.inventory_movements(material_id,revision desc);
create index inventory_movements_lot on booking.inventory_movements(lot_id,revision desc);
create index inventory_movements_reporting on booking.inventory_movements(effective_on) where direct_cost<>0;
create table booking.inventory_receipts (
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references booking.inventory_order_items,
  movement_id uuid not null unique references booking.inventory_movements,
  quantity bigint not null check (quantity>0),
  value bigint not null check (value>=0),
  created_at timestamptz not null default clock_timestamp()
);
create index inventory_receipts_line on booking.inventory_receipts(line_id);
create table booking.inventory_payables (
  receipt_id uuid primary key references booking.inventory_receipts,
  title_id uuid not null unique references booking.finance_titles,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.inventory_counts (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references booking.inventory_lots,
  expected bigint not null check (expected>=0),
  actual bigint not null check (actual>=0),
  revision bigint not null,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.inventory_count_approvals (
  count_id uuid primary key references booking.inventory_counts,
  movement_id uuid unique references booking.inventory_movements,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.inventory_templates (
  seq bigint generated always as identity primary key,
  procedure_id uuid not null references booking.treatment_procedures,
  material_id uuid not null references booking.inventory_materials,
  quantity bigint not null check (quantity between 1 and 1000000000000),
  active boolean not null,
  actor uuid not null references auth.users,
  reason text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index inventory_template_latest on booking.inventory_templates(procedure_id,material_id,seq desc);
create table booking.inventory_commands (
  actor uuid not null references auth.users,
  key uuid not null,
  digest bytea not null,
  result jsonb not null,
  primary key(actor,key)
);

do $$
declare obj text;
begin
  foreach obj in array array['inventory_materials','inventory_lots','inventory_orders','inventory_order_items',
    'inventory_order_cancel','inventory_movements','inventory_receipts','inventory_payables','inventory_counts',
    'inventory_count_approvals','inventory_templates','inventory_commands'] loop
    execute format('alter table booking.%I enable row level security',obj);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',obj);
    if obj not in ('inventory_materials','inventory_lots') then
      execute format('create trigger immutable before update or delete on booking.%I for each row execute function booking.clinical_immutable()',obj);
    end if;
  end loop;
end;
$$;

create view booking.inventory_lot_balance with (security_invoker=true) as
select l.*,coalesce(m.quantity,0)::bigint as balance,coalesce(m.revision,0) as revision
from booking.inventory_lots l left join lateral (
  select sum(quantity) as quantity,max(revision) as revision from booking.inventory_movements where lot_id=l.id
) m on true;

create view booking.inventory_material_balance with (security_invoker=true) as
select t.*,coalesce(m.quantity,0)::bigint as balance,coalesce(m.value,0)::bigint as inventory_value,m.last_date
from booking.inventory_materials t left join lateral (
  select sum(quantity) as quantity,sum(value) as value,max(effective_on) as last_date
  from booking.inventory_movements where material_id=t.id
) m on true;

revoke all on booking.inventory_lot_balance,booking.inventory_material_balance from public,anon,authenticated,service_role;

create function booking.inventory_lot(p_material booking.inventory_materials,p_code text,p_expiry date)
returns uuid language plpgsql set search_path='' as $$
declare
  label text:=case when p_material.tracks_lot then upper(nullif(btrim(p_code),'')) else 'GERAL' end;
  lot booking.inventory_lots;
begin
  if label is null or (p_material.tracks_expiry and p_expiry is null)
    or (not p_material.tracks_expiry and p_expiry is not null) then
    raise exception using errcode='BK005',message='inventory_invalid_lot';
  end if;
  select * into lot from booking.inventory_lots where material_id=p_material.id and code=label;
  if found then
    if lot.expires is distinct from p_expiry then raise exception using errcode='BK010',message='inventory_lot_expiry_conflict'; end if;
    return lot.id;
  end if;
  insert into booking.inventory_lots(material_id,code,expires) values(p_material.id,label,p_expiry) returning * into lot;
  return lot.id;
end;
$$;

-- All callers hold the same transaction lock as period closing and other inventory writes.
create function booking.inventory_post(p_lot uuid,p_kind text,p_quantity bigint,p_value bigint,p_date date,p_reason text,
  p_center uuid,p_appointment uuid,p_procedure uuid,p_reverse uuid default null)
returns uuid language plpgsql set search_path='' as $$
declare
  l booking.inventory_lot_balance;
  m booking.inventory_material_balance;
  value_change bigint:=p_value;
  cost bigint:=0;
  original booking.inventory_movements;
  result_id uuid;
begin
  perform booking.controller_lock_month(p_date);
  select * into l from booking.inventory_lot_balance where id=p_lot;
  if not found then raise exception using errcode='BK009',message='inventory_lot_unavailable'; end if;
  select * into m from booking.inventory_material_balance where id=l.material_id;
  if p_quantity is null or p_quantity=0 or abs(p_quantity)>1000000000000 or p_date<m.last_date
    or p_date>(statement_timestamp() at time zone 'America/Sao_Paulo')::date
    or p_quantity+l.balance<0 or m.balance+p_quantity>1000000000000 then
    raise exception using errcode='BK008',message='inventory_stock_or_date';
  end if;
  if p_kind='consume' and (not m.active or l.blocked or l.expires<(statement_timestamp() at time zone 'America/Sao_Paulo')::date
    or l.expires<p_date or exists(select 1 from booking.inventory_lot_balance alt
      where alt.material_id=m.id and alt.balance>0 and not alt.blocked
      and alt.expires>=(statement_timestamp() at time zone 'America/Sao_Paulo')::date and alt.expires<l.expires)) then
    raise exception using errcode='BK008',message='inventory_fefo_or_blocked';
  end if;
  if value_change is null then
    value_change:=case when m.balance=0 then 0
      when m.balance+p_quantity=0 then -m.inventory_value
      else round(m.inventory_value::numeric*p_quantity/m.balance)::bigint end;
  end if;
  if m.inventory_value+value_change not between 0 and 1000000000000
    or (m.balance+p_quantity=0 and m.inventory_value+value_change<>0) then
    raise exception using errcode='BK008',message='inventory_valuation_conflict';
  end if;
  if p_kind in ('consume','loss','discard','count-adjust') then cost:=-value_change; end if;
  if p_reverse is not null then
    select * into original from booking.inventory_movements where id=p_reverse;
    cost:=-original.direct_cost;
  end if;
  if cost<>0 and not exists(select 1 from booking.controller_dimensions where id=p_center and kind='center' and (active or p_reverse is not null)) then
    raise exception using errcode='BK005',message='inventory_center_unavailable';
  end if;
  insert into booking.inventory_movements(material_id,lot_id,kind,quantity,value,effective_on,reason,appointment_id,procedure_id,
    patient_id,professional_id,center_id,direct_cost,reverses,actor)
  values(m.id,l.id,p_kind,p_quantity,value_change,p_date,p_reason,p_appointment,p_procedure,
    coalesce(original.patient_id,(select patient_id from booking.appointments where id=p_appointment)),
    coalesce(original.professional_id,(select professional_id from booking.appointments where id=p_appointment)),
    p_center,cost,p_reverse,auth.uid())
  returning id into result_id;
  return result_id;
end;
$$;

create view booking.inventory_active_receipts with (security_invoker=true) as
select r.* from booking.inventory_receipts r
where not exists(select 1 from booking.inventory_movements m where m.reverses=r.movement_id);
revoke all on booking.inventory_active_receipts from public,anon,authenticated,service_role;

create function booking.inventory_appointment(p_scope jsonb,p_id uuid,p_procedure uuid)
returns void language plpgsql set search_path='' as $$
declare professional uuid;
begin
  select a.professional_id into professional from booking.appointments a
  join booking.reception_journeys j on j.appointment_id=a.id and j.professional_id=a.professional_id
  where a.id=p_id and a.status in ('confirmado','concluido') and j.started_at<=statement_timestamp()
    and booking.treatment_active_patient(a.patient_id) for share of a,j;
  if professional is null or not exists(select 1 from booking.treatment_procedures where id=p_procedure and active) then
    raise exception using errcode='BK009',message='inventory_encounter_unavailable';
  end if;
  perform booking.treatment_require(p_scope,'inventory.consume',professional);
end;
$$;

create function booking_api.admin_inventory_write(p_key uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  s jsonb:=booking_api.admin_context();
  user_id uuid:=auth.uid();
  op text:=p_data->>'op';
  kind text:=p_data->>'kind';
  target uuid:=(p_data->>'id')::uuid;
  lot_id uuid:=(p_data->>'lot')::uuid;
  center uuid:=(p_data->>'center')::uuid;
  appointment uuid:=(p_data->>'appointment')::uuid;
  procedure uuid:=(p_data->>'procedure')::uuid;
  supplier uuid:=(p_data->>'supplier')::uuid;
  pay_category uuid:=(p_data->>'categoryId')::uuid;
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  day date:=coalesce((p_data->>'date')::date,today);
  reason text:=btrim(coalesce(p_data->>'reason',''));
  required_grant text;
  quantity bigint:=(p_data->>'quantity')::bigint;
  amount bigint:=(p_data->>'amount')::bigint;
  freight bigint:=coalesce((p_data->>'freight')::bigint,0);
  parts integer:=coalesce((p_data->>'parts')::integer,1);
  base_total bigint;
  cumulative numeric:=0;
  allocated bigint:=0;
  current_allocated bigint;
  net bigint;
  item record;
  rows jsonb;
  stocked booking.inventory_materials;
  lot booking.inventory_lot_balance;
  movement booking.inventory_movements;
  purchase booking.inventory_orders;
  line booking.inventory_order_items;
  receipt booking.inventory_active_receipts;
  counted booking.inventory_counts;
  saved booking.inventory_commands;
  previous_quantity bigint;
  previous_value bigint;
  new_movement uuid;
  payable uuid;
  result_id uuid;
  signature bytea;
  result jsonb;
begin
  required_grant:=case
    when op in ('material','material-active','template') then 'inventory.manage'
    when op in ('order','cancel') then 'inventory.purchase'
    when op='receive' or (op='move' and kind='purchase') then 'inventory.receive'
    when op='return' or (op='move' and kind='consume') then 'inventory.consume'
    when op='payable' then 'inventory.payable'
    when op in ('block','count','approve','reverse') or (op='move' and kind in ('loss','discard','supplier-return')) then 'inventory.adjust'
  end;
  perform booking.treatment_require(s,'inventory.read');
  perform booking.treatment_require(s,required_grant);
  if p_key is null or required_grant is null or octet_length(p_data::text)>32000 or length(reason) not between 2 and 500 then
    raise exception using errcode='BK005',message='inventory_invalid_command';
  end if;
  perform 1 from booking.admin_users where booking.admin_users.user_id=auth.uid() for share;
  perform pg_advisory_xact_lock(1800,0);
  s:=booking_api.admin_context();
  perform booking.treatment_require(s,'inventory.read');
  perform booking.treatment_require(s,required_grant);
  signature:=sha256(convert_to(p_data::text,'UTF8'));
  select * into saved from booking.inventory_commands where actor=user_id and key=p_key;
  if found then
    if saved.digest<>signature then raise exception using errcode='BK004',message='inventory_key_conflict'; end if;
    return saved.result;
  end if;
  if day>today or not isfinite(day) then raise exception using errcode='BK005',message='inventory_invalid_date'; end if;
  if op='material' then
    if supplier is not null then perform booking.finance_catalog_id(supplier,'supplier'); end if;
    if target is null then
      insert into booking.inventory_materials(code,barcode,name,description,category,manufacturer,purchase_unit,consumption_unit,
        conversion,supplier_id,minimum,maximum,location,tracks_lot,tracks_expiry)
      values(upper(btrim(p_data->>'code')),nullif(btrim(p_data->>'barcode'),''),btrim(p_data->>'name'),coalesce(btrim(p_data->>'description'),''),
        btrim(p_data->>'category'),btrim(p_data->>'manufacturer'),btrim(p_data->>'purchaseUnit'),btrim(p_data->>'consumptionUnit'),
        (p_data->>'conversion')::bigint,supplier,(p_data->>'minimum')::bigint,(p_data->>'maximum')::bigint,
        btrim(p_data->>'location'),coalesce((p_data->>'tracksLot')::boolean,false),coalesce((p_data->>'tracksExpiry')::boolean,false)) returning id into result_id;
    else
      -- Historical quantities retain the original units and lot policy.
      update booking.inventory_materials set barcode=nullif(btrim(p_data->>'barcode'),''),name=btrim(p_data->>'name'),
        description=coalesce(btrim(p_data->>'description'),''),category=btrim(p_data->>'category'),manufacturer=btrim(p_data->>'manufacturer'),
        supplier_id=supplier,minimum=(p_data->>'minimum')::bigint,maximum=(p_data->>'maximum')::bigint,location=btrim(p_data->>'location')
      where id=target returning id into result_id;
    end if;
  elsif op='material-active' then
    update booking.inventory_materials set active=(p_data->>'active')::boolean where id=target returning id into result_id;
  elsif op='block' then
    update booking.inventory_lots set blocked=(p_data->>'blocked')::boolean where id=target returning id into result_id;
  elsif op='order' then
    perform booking.finance_catalog_id(supplier,'supplier');
    rows:=p_data->'items';
    if jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows) not between 1 and 30 or freight<0 then
      raise exception using errcode='BK005',message='inventory_invalid_order';
    end if;
    select coalesce(sum(round(x.quantity::numeric*x.price/1000)-x.discount),0) into base_total
    from jsonb_to_recordset(rows) x(material uuid,quantity bigint,price bigint,discount bigint);
    insert into booking.inventory_orders(supplier_id,expected_on,freight,total,author)
      values(supplier,(p_data->>'expected')::date,freight,base_total+freight,user_id) returning id into result_id;
    for item in select * from jsonb_to_recordset(rows) x(material uuid,quantity bigint,price bigint,discount bigint) order by material loop
      select * into stocked from booking.inventory_materials where id=item.material and active;
      net:=round(item.quantity::numeric*item.price/1000)::bigint-item.discount;
      if not found or item.quantity is null or item.quantity not between 1 and 1000000000
        or item.price is null or item.price not between 0 and 1000000000000 or item.discount is null or item.discount<0
        or net<0 or mod(item.quantity::numeric*stocked.conversion,1000)<>0
        or item.quantity::numeric*stocked.conversion/1000>1000000000000 then
        raise exception using errcode='BK005',message='inventory_invalid_order_line';
      end if;
      cumulative:=cumulative+case when base_total=0 then 1 else net end;
      current_allocated:=round(freight::numeric*cumulative/(case when base_total=0 then jsonb_array_length(rows) else base_total end))::bigint;
      insert into booking.inventory_order_items(order_id,material_id,purchase_quantity,quantity,unit_price,discount,freight,total)
      values(result_id,item.material,item.quantity,item.quantity*stocked.conversion/1000,item.price,item.discount,
        current_allocated-allocated,net+current_allocated-allocated);
      allocated:=current_allocated;
    end loop;
  elsif op='cancel' then
    if not exists(select 1 from booking.inventory_orders where id=target) or not exists(
      select 1 from booking.inventory_order_items i where i.order_id=target and i.quantity>
        coalesce((select sum(r.quantity) from booking.inventory_active_receipts r where r.line_id=i.id),0)) then
      raise exception using errcode='BK008',message='inventory_order_has_no_open_quantity';
    end if;
    insert into booking.inventory_order_cancel(order_id,reason,actor) values(target,reason,user_id);
    result_id:=target;
  elsif op='receive' then
    select * into line from booking.inventory_order_items where id=target;
    select * into stocked from booking.inventory_materials where id=line.material_id and active;
    select coalesce(sum(r.quantity),0),coalesce(sum(r.value),0) into previous_quantity,previous_value
      from booking.inventory_active_receipts r where r.line_id=line.id;
    if line.id is null or stocked.id is null or quantity is null or quantity<=0 or quantity>line.quantity-previous_quantity
      or exists(select 1 from booking.inventory_order_cancel where order_id=line.order_id) then
      raise exception using errcode='BK008',message='inventory_order_not_receivable';
    end if;
    if previous_quantity+quantity=line.quantity then amount:=line.total-previous_value;
    else amount:=greatest(0,least(line.total-previous_value,round(line.total::numeric*(previous_quantity+quantity)/line.quantity)::bigint-previous_value)); end if;
    lot_id:=booking.inventory_lot(stocked,p_data->>'lotCode',(p_data->>'expiry')::date);
    new_movement:=booking.inventory_post(lot_id,'purchase',quantity,amount,day,reason,null,null,null);
    insert into booking.inventory_receipts(line_id,movement_id,quantity,value)
     values(line.id,new_movement,quantity,amount) returning id into result_id;
  elsif op='payable' then
    perform booking.treatment_require(s,'finance.read');
    perform booking.treatment_require(s,'finance.create');
    select * into receipt from booking.inventory_active_receipts where id=target;
    if not found or receipt.value<=0 or parts not between 1 and least(receipt.value,48) then
      raise exception using errcode='BK008',message='inventory_receipt_has_no_payable';
    end if;
    if exists(select 1 from booking.inventory_payables where receipt_id=target) then
      raise exception using errcode='BK010',message='inventory_receipt_already_billed';
    end if;
    select o.* into purchase from booking.inventory_orders o join booking.inventory_order_items i on i.order_id=o.id where i.id=receipt.line_id;
    select m.* into movement from booking.inventory_movements m where m.id=receipt.movement_id;
    insert into booking.finance_titles(kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
    values('payable','Compra de estoque',purchase.supplier_id,booking.finance_catalog_id(pay_category,'category'),receipt.value,0,0,0,movement.effective_on,user_id)
    returning id into payable;
    perform booking.finance_split(payable,(p_data->>'due')::date,null,booking.treatment_installments(receipt.value,0,parts),0,receipt.value);
    insert into booking.inventory_payables(receipt_id,title_id,actor) values(receipt.id,payable,user_id);
    insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
    select payable,a.id,c.id,reason,user_id from booking.controller_dimensions a cross join booking.controller_dimensions c
      where a.kind='account' and a.code='3.1' and c.kind='center' and c.code='GERAL';
    result_id:=payable;
  elsif op='move' then
    if quantity is null or quantity<=0 then raise exception using errcode='BK005',message='inventory_invalid_quantity'; end if;
    if kind='purchase' then
      perform booking.treatment_require(s,'inventory.purchase');
      select * into stocked from booking.inventory_materials where id=target and active;
      if not found or amount is null or amount<0 then raise exception using errcode='BK005',message='inventory_invalid_purchase'; end if;
      lot_id:=booking.inventory_lot(stocked,p_data->>'lotCode',(p_data->>'expiry')::date);
    else
      lot_id:=target;
      quantity:=-quantity;
      amount:=null;
    end if;
    if kind='consume' then
      if p_data->'confirm' is distinct from 'true'::jsonb then raise exception using errcode='BK005',message='inventory_confirmation_required'; end if;
      if appointment is not null or procedure is not null or s->>'perfil'='dentista' then
        perform booking.inventory_appointment(s,appointment,procedure);
      end if;
    else
      appointment:=null;
      procedure:=null;
    end if;
    result_id:=booking.inventory_post(lot_id,kind,quantity,amount,day,reason,center,appointment,procedure);
  elsif op in ('return','reverse') then
    select * into movement from booking.inventory_movements where id=target;
    if not found or movement.reverses is not null or (op='return' and movement.kind<>'consume')
      or exists(select 1 from booking.inventory_movements where reverses=target)
      or exists(select 1 from booking.inventory_receipts r join booking.inventory_payables p on p.receipt_id=r.id where r.movement_id=target) then
      raise exception using errcode='BK008',message='inventory_not_reversible';
    end if;
    if op='return' then
      if s->>'perfil'='dentista' and movement.professional_id is null then
        raise exception using errcode='42501',message='inventory_encounter_scope';
      end if;
      perform booking.treatment_require(s,'inventory.consume',movement.professional_id);
    end if;
    result_id:=booking.inventory_post(movement.lot_id,op,-movement.quantity,-movement.value,day,reason,movement.center_id,
      movement.appointment_id,movement.procedure_id,movement.id);
  elsif op='count' then
    select * into lot from booking.inventory_lot_balance where id=target;
    if not found or quantity is null or quantity not between 0 and 1000000000000 then
      raise exception using errcode='BK005',message='inventory_invalid_count';
    end if;
    insert into booking.inventory_counts(lot_id,expected,actual,revision,reason,actor)
      values(lot.id,lot.balance,quantity,lot.revision,reason,user_id) returning id into result_id;
  elsif op='approve' then
    select * into counted from booking.inventory_counts where id=target;
    select * into lot from booking.inventory_lot_balance where id=counted.lot_id;
    if not found or lot.revision<>counted.revision
      or exists(select 1 from booking.inventory_count_approvals where count_id=target) then
      raise exception using errcode='BK010',message='inventory_count_stale';
    end if;
    if counted.actual<>counted.expected then
      new_movement:=booking.inventory_post(lot.id,'count-adjust',counted.actual-counted.expected,null,day,reason,center,null,null);
    end if;
    insert into booking.inventory_count_approvals(count_id,movement_id,reason,actor)
      values(counted.id,new_movement,reason,user_id);
    result_id:=target;
  elsif op='template' then
    if not exists(select 1 from booking.treatment_procedures where id=procedure and active)
      or not exists(select 1 from booking.inventory_materials where id=target and active) then
      raise exception using errcode='BK009',message='inventory_template_unavailable';
    end if;
    insert into booking.inventory_templates(procedure_id,material_id,quantity,active,actor,reason)
      values(procedure,target,quantity,(p_data->>'active')::boolean,user_id,reason);
    result_id:=target;
  end if;
  if result_id is null then raise exception using errcode='BK009',message='inventory_object_unavailable'; end if;
  result:=jsonb_build_object('id',result_id);
  insert into booking.inventory_commands values(user_id,p_key,signature,result);
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(user_id,'inventory.change',result_id,gen_random_uuid(),'permitido',
      jsonb_strip_nulls(jsonb_build_object('categoria','estoque','operacao',op,'movimento',kind)));
  return result;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='inventory_invalid_fields';
when unique_violation then raise exception using errcode='BK010',message='inventory_duplicate';
end;
$$;

create function booking.inventory_finance_guard() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from booking.inventory_payables where title_id=new.title_id) then
    if tg_table_name='controller_recognition' then
      raise exception using errcode='BK008',message='inventory_cost_recognized_on_use';
    end if;
    if new.account_id is distinct from (select id from booking.controller_dimensions where kind='account' and code='3.1') then
      raise exception using errcode='BK008',message='inventory_cost_classification';
    end if;
  end if;
  return new;
end;
$$;
create trigger inventory_finance_guard before insert on booking.controller_recognition
for each row execute function booking.inventory_finance_guard();
create trigger inventory_finance_guard before insert on booking.controller_classifications
for each row execute function booking.inventory_finance_guard();

create function booking_api.admin_inventory_query(p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  s jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  filter_material uuid:=(p_data->>'material')::uuid;
  filter_lot uuid:=(p_data->>'lot')::uuid;
  filter_status text:=coalesce(p_data->>'status','all');
  filter_kind text:=p_data->>'kind';
  q text:=lower(btrim(coalesce(p_data->>'search','')));
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  first_day date:=coalesce((p_data->>'from')::date,booking.controller_month(today));
  last_day date:=coalesce((p_data->>'to')::date,today);
  page_no integer:=coalesce((p_data->>'page')::integer,0);
  financial boolean:=s->'permissoes' ?| array['inventory.manage','inventory.purchase','inventory.payable','inventory.adjust'];
  receiving boolean:=s->'permissoes' ? 'inventory.receive';
  staff uuid:=(s->>'profissionalId')::uuid;
begin
  perform booking.treatment_require(s,'inventory.read');
  if op='recover' then
    perform pg_advisory_xact_lock(1800,0);
    return (select result from booking.inventory_commands where actor=auth.uid() and key=target);
  end if;
  if length(q)>120 or page_no not between 0 and 10000 or not isfinite(first_day) or not isfinite(last_day) or first_day>last_day then
    raise exception using errcode='BK005',message='inventory_invalid_filter';
  end if;
  case op
  when 'options' then
    return jsonb_build_object(
      'suppliers',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id)
        from booking.finance_catalog where kind='supplier' and (financial or receiving)),'[]'),
      'categories',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id)
        from booking.finance_catalog where kind='category' and s->'permissoes' ? 'inventory.payable'),'[]'),
      'centers',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by code)
        from booking.controller_dimensions where kind='center' and active),'[]'),
      'procedures',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id)
        from booking.treatment_procedures where active and s->'permissoes' ?| array['inventory.manage','inventory.consume']),'[]'),
      'appointments',coalesce((select jsonb_agg(to_jsonb(a) order by starts_at desc,id) from (
        select a.id,a.starts_at,a.protocol from booking.appointments a
        join booking.reception_journeys j on j.appointment_id=a.id and j.professional_id=a.professional_id
        where a.status in ('confirmado','concluido') and j.started_at<=statement_timestamp() and booking.treatment_active_patient(a.patient_id)
          and s->'permissoes' ? 'inventory.consume' and (s->>'perfil'<>'dentista' or a.professional_id=staff)
        order by a.starts_at desc,a.id limit 40
      ) a),'[]'));
  when 'materials' then
    return (select coalesce(jsonb_agg(to_jsonb(rows) order by name,id),'[]') from (
      select m.id,m.code,m.barcode,m.name,m.description,m.category,m.manufacturer,m.purchase_unit,m.consumption_unit,
        m.conversion,m.minimum,m.maximum,m.location,m.tracks_lot,m.tracks_expiry,m.active,m.balance,
        case when financial then m.inventory_value end as inventory_value,
        case when financial or receiving then m.supplier_id end as supplier_id,
        case when financial or receiving then supplier.name end as supplier,
        coalesce(l.expiring,0) as expiring,coalesce(l.blocked,0) as blocked
      from booking.inventory_material_balance m left join booking.finance_catalog supplier on supplier.id=m.supplier_id
      left join lateral (
        select count(*) filter(where expires<=today+30 and balance>0) expiring,count(*) filter(where blocked and balance>0) blocked
        from booking.inventory_lot_balance where material_id=m.id
      ) l on true
      where (target is null or m.id=target) and
        (q='' or strpos(lower(m.code||' '||m.name||' '||m.category||' '||m.manufacturer||' '||coalesce(m.barcode,'')),q)>0)
        and case filter_status when 'active' then m.active when 'inactive' then not m.active when 'low' then m.active and m.balance<=m.minimum
          when 'above' then m.balance>m.maximum when 'expiry' then l.expiring>0 when 'blocked' then l.blocked>0 else true end
      order by m.name,m.id offset page_no*25 limit 25
    ) rows);
  when 'lots' then
    return (select coalesce(jsonb_agg(to_jsonb(l) order by expires nulls last,code,id),'[]') from (
      select id,material_id,code,expires,blocked,balance
      from booking.inventory_lot_balance where material_id=target
      order by expires nulls last,code,id offset page_no*25 limit 25
    ) l);
  when 'movements' then
    return (select coalesce(jsonb_agg(to_jsonb(v) order by revision desc),'[]') from (
      select m.id,m.revision,m.material_id,t.name as material,t.consumption_unit,l.code as lot,m.kind,m.quantity,m.effective_on,
        case when financial then m.value end as value,m.reverses,
        exists(select 1 from booking.inventory_movements x where x.reverses=m.id) as reversed,
        case when (financial and m.appointment_id is null) or (staff is not null and m.professional_id=staff) then m.reason end as reason,
        case when staff is not null and m.professional_id=staff then m.appointment_id end as appointment
      from booking.inventory_movements m join booking.inventory_materials t on t.id=m.material_id join booking.inventory_lots l on l.id=m.lot_id
      where (filter_material is null or m.material_id=filter_material) and (filter_lot is null or m.lot_id=filter_lot)
        and (filter_kind is null or m.kind=filter_kind) and (q='' or strpos(lower(t.name||' '||t.code||' '||l.code),q)>0)
        and m.effective_on between first_day and last_day
        and (s->>'perfil'<>'dentista' or m.appointment_id is null or m.professional_id=staff)
      order by revision desc offset page_no*25 limit 25
    ) v);
  when 'summary' then
    return jsonb_build_object('materials',(select count(*) from booking.inventory_materials where active),
      'low',(select count(*) from booking.inventory_material_balance where active and balance<=minimum),
      'expiry',(select count(*) from booking.inventory_lot_balance where expires<=today+30 and balance>0),
      'blocked',(select count(*) from booking.inventory_lot_balance where blocked and balance>0),
      'value',case when financial then (select coalesce(sum(inventory_value),0) from booking.inventory_material_balance) end,
      'period',coalesce((select jsonb_agg(to_jsonb(v) order by material,id) from (
        select t.id,t.name as material,t.consumption_unit,
          coalesce(sum(-m.quantity) filter(where m.kind='consume' or original.kind='consume'),0) as consumed,
          coalesce(sum(-m.quantity) filter(where m.kind='loss' or original.kind='loss'),0) as lost,
          coalesce(sum(-m.quantity) filter(where m.kind='discard' or original.kind='discard'),0) as discarded
        from booking.inventory_movements m join booking.inventory_materials t on t.id=m.material_id
        left join booking.inventory_movements original on original.id=m.reverses
        where m.effective_on between first_day and last_day and (s->>'perfil'<>'dentista' or m.appointment_id is null or m.professional_id=staff)
          and (m.kind in ('consume','loss','discard') or original.kind in ('consume','loss','discard'))
        group by t.id,t.name,t.consumption_unit order by t.name,t.id offset page_no*25 limit 25
      ) v),'[]'));
  when 'counts' then
    perform booking.treatment_require(s,'inventory.adjust');
    return (select coalesce(jsonb_agg(to_jsonb(v) order by created_at desc,id),'[]') from (
      select c.id,c.expected,c.actual,c.created_at,c.actor,c.reason,a.created_at as approved_at,a.reason as approval_reason,
        l.code as lot,t.name as material,t.consumption_unit
      from booking.inventory_counts c join booking.inventory_lots l on l.id=c.lot_id join booking.inventory_materials t on t.id=l.material_id
      left join booking.inventory_count_approvals a on a.count_id=c.id
      where (target is null or t.id=target) order by c.created_at desc,c.id offset page_no*25 limit 25
    ) v);
  when 'templates' then
    if not (s->'permissoes' ?| array['inventory.manage','inventory.consume']) then
      raise exception using errcode='42501',message='inventory_templates_denied';
    end if;
    return (select coalesce(jsonb_agg(to_jsonb(v) order by material,id),'[]') from (
      select distinct on (t.material_id) t.seq as id,t.material_id,m.name as material,m.consumption_unit,t.quantity,t.active
      from booking.inventory_templates t join booking.inventory_materials m on m.id=t.material_id where t.procedure_id=target
      order by t.material_id,t.seq desc offset page_no*25 limit 25
    ) v);
  when 'orders' then
    if not (s->'permissoes' ?| array['inventory.purchase','inventory.receive','inventory.payable']) then
      raise exception using errcode='42501',message='inventory_orders_denied';
    end if;
    return (select coalesce(jsonb_agg(to_jsonb(v) order by created_at desc,id),'[]') from (
      select o.id,supplier.name as supplier,o.expected_on,o.created_at,
        case when financial then o.freight end as freight,case when financial then o.total end as total,
        cancelled.reason as cancel_reason,cancelled.created_at as cancelled_at,
        case when cancelled.order_id is not null then 'cancelled' when tally.open_count=0 then 'received'
          when tally.any_received then 'partial' else 'ordered' end as status,
        (select jsonb_agg(jsonb_build_object('id',i.id,'material',t.name,'purchase_unit',t.purchase_unit,'consumption_unit',t.consumption_unit,
           'tracks_lot',t.tracks_lot,'tracks_expiry',t.tracks_expiry,'purchase_quantity',i.purchase_quantity,'quantity',i.quantity,
           'unit_price',case when financial then i.unit_price end,'discount',case when financial then i.discount end,
           'freight',case when financial then i.freight end,'total',case when financial then i.total end,
           'received',coalesce((select sum(r.quantity) from booking.inventory_active_receipts r where r.line_id=i.id),0),
           'receipts',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'quantity',r.quantity,'created_at',r.created_at,
             'value',case when financial then r.value end,'payable',case when financial then p.title_id end,
             'reversed',not exists(select 1 from booking.inventory_active_receipts live where live.id=r.id)) order by r.created_at,r.id)
             from booking.inventory_receipts r left join booking.inventory_payables p on p.receipt_id=r.id where r.line_id=i.id),'[]')
          ) order by t.name,i.id) from booking.inventory_order_items i join booking.inventory_materials t on t.id=i.material_id
          where i.order_id=o.id) as items
      from booking.inventory_orders o join booking.finance_catalog supplier on supplier.id=o.supplier_id
      left join booking.inventory_order_cancel cancelled on cancelled.order_id=o.id
      cross join lateral (
        select count(*) filter(where i.quantity>r.received) open_count, bool_or(r.received>0) any_received
        from booking.inventory_order_items i cross join lateral (
          select coalesce(sum(quantity),0) received from booking.inventory_active_receipts where line_id=i.id
        ) r where i.order_id=o.id
      ) tally where (target is null or o.id=target) and (q='' or strpos(lower(supplier.name||' '||o.id::text),q)>0)
        and (filter_status='all' or filter_status=case when cancelled.order_id is not null then 'cancelled' when tally.open_count=0 then 'received'
          when tally.any_received then 'partial' else 'ordered' end)
      order by created_at desc,o.id offset page_no*20 limit 20
    ) v);
  else raise exception using errcode='BK005',message='inventory_invalid_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='inventory_invalid_query';
end;
$$;

revoke all on function booking.inventory_lot(booking.inventory_materials,text,date),booking.inventory_post(uuid,text,bigint,bigint,date,text,uuid,uuid,uuid,uuid),
  booking.inventory_appointment(jsonb,uuid,uuid),booking.inventory_finance_guard()
  from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_context(),booking_api.admin_inventory_query(jsonb),booking_api.admin_inventory_write(uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context(),booking_api.admin_inventory_query(jsonb),booking_api.admin_inventory_write(uuid,jsonb)
  to authenticated;

-- Include inventory consumption and losses in accrual DRE using the original recorded cost.
create or replace function booking.controller_report(p_from date,p_to date,p_regime text,p_center uuid) returns jsonb
language sql stable set search_path='' as $$
  with classified as (
    select a.*,coalesce(d.bucket,'unclassified') as bucket
    from booking.controller_activity a
    left join lateral (select account_id,center_id from booking.controller_classifications
      where title_id=a.title_id order by seq desc limit 1) cl on true
    left join booking.controller_dimensions d on d.id=cl.account_id
    where a.regime=p_regime and a.effective_on between p_from and p_to and (p_center is null or cl.center_id=p_center)
    union all
    select 'accrual',m.effective_on,m.id,null,null,-m.direct_cost,0,0,'direct'
    from booking.inventory_movements m
    where p_regime='accrual' and m.direct_cost<>0 and m.effective_on between p_from and p_to
      and (p_center is null or p_center=m.center_id)
  ), totals as (
    select coalesce(sum(amount) filter(where bucket='revenue'),0) as gross,
      coalesce(sum(amount) filter(where bucket='deduction'),0)+coalesce(sum(deduction) filter(where bucket='revenue'),0) as deductions,
      coalesce(sum(amount) filter(where bucket='direct'),0) as direct,
      coalesce(sum(amount) filter(where bucket='admin'),0) as admin,
      coalesce(sum(amount) filter(where bucket='commercial'),0) as commercial,
      coalesce(sum(amount) filter(where bucket='financial'),0)+coalesce(sum(fee),0) as financial,
      coalesce(sum(amount+deduction) filter(where bucket='other'),0) as other,
      coalesce(sum(amount) filter(where bucket='unclassified'),0) as unclassified,
      count(*) filter(where bucket='unclassified') as unclassified_count
    from classified
  ), metrics as (
    select *,gross+deductions as net,gross+deductions+direct as gross_result,
      gross+deductions+direct+admin+commercial as operating,
      gross+deductions+direct+admin+commercial+financial+other as result from totals
  )
  select to_jsonb(metrics)||jsonb_build_object(
    'gross_margin',round(100*gross_result/nullif(net,0),2),
    'operating_margin',round(100*operating/nullif(net,0),2),
    'margin',round(100*result/nullif(net,0),2)) from metrics;
$$;

create or replace function booking_api.admin_controller_query(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  account uuid:=(p_data->>'account')::uuid;
  center uuid:=(p_data->>'center')::uuid;
  target uuid:=(p_data->>'id')::uuid;
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  month_start date:=booking.controller_month(coalesce((p_data->>'date')::date,today));
  start_date date:=coalesce((p_data->>'from')::date,month_start);
  end_date date:=coalesce((p_data->>'to')::date,(month_start+interval '1 month - 1 day')::date);
  regime text:=coalesce(p_data->>'regime','cash');
  page_no integer:=coalesce((p_data->>'page')::integer,0);
begin
  perform booking.treatment_require(scope,'controller.read');
  if op='recover' then
    perform pg_advisory_xact_lock(1800,0);
    return (select result from booking.controller_commands where actor=auth.uid() and key=target);
  end if;
  if not isfinite(start_date) or not isfinite(end_date) or start_date>end_date
    or end_date-start_date>3660 or page_no not between 0 and 10000 or regime not in ('cash','accrual') then
    raise exception using errcode='BK005',message='controller_invalid_filter';
  end if;
  case op
  when 'options' then
    return jsonb_build_object('dimensions',coalesce((select jsonb_agg(to_jsonb(d) order by kind,code) from booking.controller_dimensions d),'[]'),
      'banks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name)
      from booking.finance_catalog where kind='account' and code is distinct from 'cash'),'[]'));
  when 'report','export' then
    if op='export' then perform booking.treatment_require(scope,'controller.export'); end if;
    if center is not null and not exists(select 1 from booking.controller_dimensions where id=center and kind='center') then
      raise exception using errcode='BK009',message='controller_center_unavailable';
    end if;
    return booking.controller_report(start_date,end_date,regime,center)||jsonb_build_object('from',start_date,'to',end_date,'regime',regime,
      'center',(select name from booking.controller_dimensions where id=center and kind='center'),
      'monthly',coalesce((select jsonb_agg(
        jsonb_build_object('month',g.month::date,'goal',case when center is null then
          (select jsonb_build_object('revenue',revenue,'result',result) from booking.controller_goals where month=g.month::date order by seq desc limit 1) end,
          'actual',booking.controller_report(greatest(start_date,g.month::date),least(end_date,(g.month+interval '1 month - 1 day')::date),regime,center)) order by g.month)
        from generate_series(booking.controller_month(start_date)::timestamp,booking.controller_month(end_date)::timestamp,interval '1 month') g(month)),'[]'),
      'without_competence',coalesce((select count(*) from booking.finance_titles t
        left join lateral (select c.center_id from booking.controller_classifications c where c.title_id=t.id order by c.seq desc limit 1) cl on true
        where not exists(select 1 from booking.inventory_payables p where p.title_id=t.id)
        and t.competency between start_date and end_date and (center is null or cl.center_id=center)
        and exists(select 1 from booking.finance_balances b where b.title_id=t.id and b.status<>'cancelled')
        and not exists(select 1 from booking.controller_recognition r where r.title_id=t.id and r.reversed_id is null
          and not exists(select 1 from booking.controller_recognition x where x.reversed_id=r.id))),0));
  when 'titles' then
    return (select coalesce(jsonb_agg(to_jsonb(rows) order by competency desc,id),'[]') from (
      select t.id,t.kind,t.description,t.competency,t.total,cl.account_id,cl.center_id,r.id as recognition,
        r.effective_on as recognized_on
      from booking.finance_titles t left join lateral (
        select c.account_id,c.center_id from booking.controller_classifications c where c.title_id=t.id order by seq desc limit 1
      ) cl on true left join lateral (
        select x.id,x.effective_on from booking.controller_recognition x where x.title_id=t.id and x.reversed_id is null
          and not exists(select 1 from booking.controller_recognition y where y.reversed_id=x.id) order by x.created_at desc limit 1
      ) r on true
      where not exists(select 1 from booking.inventory_payables p where p.title_id=t.id)
        and t.competency between start_date and end_date and (not coalesce((p_data->>'pending')::boolean,false) or cl.account_id is null or r.id is null)
      order by competency desc,t.id offset page_no*25 limit 25
    ) rows);
  when 'history' then
    return jsonb_build_object(
      'classifications',coalesce((select jsonb_agg(to_jsonb(c) order by seq desc) from booking.controller_classifications c where title_id=target),'[]'),
      'recognitions',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id) from booking.controller_recognition r where title_id=target),'[]'));
  when 'month' then
    return jsonb_build_object('month',month_start,'banks',booking.controller_bank_review(month_start),
      'closed',coalesce((select closed from booking.controller_periods where month=month_start order by seq desc limit 1),false),
      'history',coalesce((select jsonb_agg(to_jsonb(p) order by seq desc) from booking.controller_periods p where month=month_start),'[]'),
      'goals',coalesce((select jsonb_agg(to_jsonb(g) order by seq desc) from booking.controller_goals g where month=month_start),'[]'),
      'unclassified',booking.controller_report(month_start,(month_start+interval '1 month - 1 day')::date,'cash',null)->'unclassified_count');
  when 'bank' then
    perform booking.finance_catalog_id(account,'account');
    return (
      with unmatched_statements as (
        select s.id,s.booked_on,s.amount,s.reference from booking.controller_statement s
        where s.account_id=account and s.booked_on between start_date and end_date
          and not exists(select 1 from booking.controller_active_matches m where m.account_id=account and m.statement_ids @> array[s.id])
        order by s.booked_on,s.id offset page_no*50 limit 50
      ), available_cash as (
        select c.id,c.effective_on,c.amount,c.kind from booking.finance_cash c
        where c.account_id=account and c.amount<>0 and c.kind<>'opening' and c.effective_on between start_date and end_date
          and not exists(select 1 from booking.controller_active_matches m where m.account_id=account and m.cash_ids @> array[c.id])
        order by c.effective_on,c.id offset page_no*50 limit 50
      )
      select jsonb_build_object(
        'statements',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('suggested',(
          select c.id from available_cash c where c.amount=s.amount and abs(c.effective_on-s.booked_on)<=3
          order by (c.id::text=lower(s.reference)) desc,abs(c.effective_on-s.booked_on),c.effective_on,c.id limit 1)) order by booked_on,id) from unmatched_statements s),'[]'),
        'movements',coalesce((select jsonb_agg(to_jsonb(c) order by effective_on,id) from available_cash c),'[]'),
        'history',coalesce((select jsonb_agg(to_jsonb(h) order by created_at desc,id) from (
          select m.*,u.created_at as undone_at,u.reason as undo_reason,u.actor as undo_actor,
            (select sum(s.amount) from booking.controller_statement s where s.id=any(m.statement_ids)) as statement_total,
            (select sum(c.amount) from booking.finance_cash c where c.account_id=m.account_id and c.id=any(m.cash_ids)) as internal_total
          from booking.controller_matches m left join booking.controller_unmatches u on u.match_id=m.id
          where m.account_id=account and exists(select 1 from booking.controller_statement s where s.id=any(m.statement_ids)
            and s.booked_on between start_date and end_date)
          order by m.created_at desc,m.id offset page_no*50 limit 50) h),'[]'),
        'balances',coalesce((select jsonb_agg(to_jsonb(b) order by seq desc) from booking.controller_confirmations b
          where b.account_id=account and b.month=month_start),'[]')
      )
    );
  else raise exception using errcode='BK005',message='controller_invalid_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='controller_invalid_query';
end;
$$;
