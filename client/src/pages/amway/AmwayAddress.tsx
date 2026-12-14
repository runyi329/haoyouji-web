import { useMemo, useState } from "react";
import { ArrowLeft, Check, MapPin, Plus, Star, Trash2, X } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { chinaRegions } from "@shared/china-regions";
import "./amway-account.css";

type Address = {
  id: string | number;
  name?: string | null;
  phone?: string | null;
  province?: string | null;
  city?: string | null;
  district?: string | null;
  detail?: string | null;
  label?: string | null;
  is_default?: number | boolean | null;
};

const emptyForm = { name: "", phone: "", province: "", city: "", district: "", detail: "", label: "家" };

function formatAddress(address: Address) {
  return `${address.province || ""}${address.city && address.city !== address.province ? address.city : ""}${address.district || ""}${address.detail || ""}`;
}

export default function AmwayAddress() {
  const [, navigate] = useLocation();
  const fromCheckout = new URLSearchParams(window.location.search).get("from") === "checkout";
  const back = () => navigate(fromCheckout ? "/p/proj_6nbd4c/checkout" : "/p/proj_6nbd4c/me");
  const utils = trpc.useUtils();
  const list = trpc.address.list.useQuery(undefined, { retry: 1 });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const add = trpc.address.add.useMutation({
    onSuccess: async () => {
      await utils.address.list.invalidate();
      setOpen(false);
      setForm(emptyForm);
      toast.success("收货地址已添加");
    },
    onError: (error) => toast.error(error.message || "地址保存失败"),
  });
  const remove = trpc.address.delete.useMutation({
    onSuccess: async () => { await utils.address.list.invalidate(); toast.success("地址已删除"); },
    onError: (error) => toast.error(error.message || "删除失败"),
  });
  const setDefault = trpc.address.setDefault.useMutation({
    onSuccess: async () => { await utils.address.list.invalidate(); toast.success("已设为默认地址"); },
    onError: (error) => toast.error(error.message || "设置失败"),
  });

  const province = useMemo(() => chinaRegions.find((row) => row.name === form.province), [form.province]);
  const city = useMemo(() => province?.cities.find((row) => row.name === form.city), [province, form.city]);
  const direct = ["北京市", "天津市", "上海市", "重庆市", "香港特别行政区", "澳门特别行政区"].includes(form.province);

  const submit = () => {
    if (!form.name.trim()) return toast.error("请填写收货人姓名");
    if (!/^1\d{10}$/.test(form.phone.trim())) return toast.error("请填写 11 位手机号");
    if (!form.province) return toast.error("请选择省级地区");
    if (!direct && !form.city) return toast.error("请选择市或地区");
    if (city?.districts.length && !form.district) return toast.error("请选择区或县");
    if (form.detail.trim().length < 3) return toast.error("请填写详细地址");
    add.mutate({
      name: form.name.trim(),
      phone: form.phone.trim(),
      province: form.province,
      city: direct ? form.province : form.city,
      district: form.district,
      detail: form.detail.trim(),
      label: form.label || "家",
      isDefault: !(list.data || []).length,
    });
  };

  return (
    <div className="amway-account-page">
      <header className="amway-account-topbar">
        <button type="button" onClick={back} aria-label="返回"><ArrowLeft /></button>
        <span>收货地址</span>
        <button type="button" onClick={() => setOpen(true)} aria-label="新增地址"><Plus /></button>
      </header>
      <main className="amway-account-main">
        <div className="amway-form-note"><MapPin /> 地址保存在账户内，下单时可直接选择；新增后自动同步。</div>
        {list.isLoading ? <p className="amway-muted">正在读取地址…</p> : null}
        {!list.isLoading && !(list.data || []).length ? (
          <section className="amway-card amway-empty-cart">
            <MapPin />
            <p>还没有收货地址</p>
            <button type="button" onClick={() => setOpen(true)}>添加第一个地址</button>
          </section>
        ) : null}
        <div className="amway-address-list">
          {(list.data || []).map((address: Address) => {
            const isDefault = Number(address.is_default) === 1 || address.is_default === true;
            return (
              <section className={`amway-card amway-address-item ${isDefault ? "is-default" : ""}`} key={address.id}>
                <div className="amway-address-item-head">
                  <strong>{address.name} <small>{address.phone}</small></strong>
                  {isDefault ? <span><Star /> 默认</span> : null}
                </div>
                <p>{formatAddress(address)}</p>
                <div className="amway-address-actions">
                  {!isDefault ? (
                    <button type="button" onClick={() => setDefault.mutate({ id: String(address.id) })}><Check /> 设为默认</button>
                  ) : null}
                  <button type="button" onClick={() => { if (window.confirm("确定删除这个地址吗？")) remove.mutate({ id: String(address.id) }); }}><Trash2 /> 删除</button>
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {open ? (
        <div className="amway-modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div className="amway-modal">
            <div className="amway-modal-head"><strong>新增收货地址</strong><button type="button" onClick={() => setOpen(false)}><X /></button></div>
            <div className="amway-form-card">
              <label className="amway-form-field"><span>收货人</span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="请输入姓名" /></label>
              <label className="amway-form-field"><span>手机号</span><input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value.replace(/[^\d]/g, "").slice(0, 11) }))} placeholder="请输入 11 位手机号" inputMode="tel" /></label>
              <label className="amway-form-field"><span>省级地区</span>
                <select value={form.province} onChange={(event) => setForm((current) => ({ ...current, province: event.target.value, city: "", district: "" }))}>
                  <option value="">请选择</option>
                  {chinaRegions.map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
                </select>
              </label>
              {!direct ? (
                <label className="amway-form-field"><span>市 / 地区</span>
                  <select value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value, district: "" }))}>
                    <option value="">请选择</option>
                    {(province?.cities || []).map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
                  </select>
                </label>
              ) : null}
              {city?.districts.length ? (
                <label className="amway-form-field"><span>区 / 县</span>
                  <select value={form.district} onChange={(event) => setForm((current) => ({ ...current, district: event.target.value }))}>
                    <option value="">请选择</option>
                    {city.districts.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </label>
              ) : null}
              <label className="amway-form-field"><span>详细地址</span><textarea value={form.detail} onChange={(event) => setForm((current) => ({ ...current, detail: event.target.value }))} placeholder="街道、楼栋、门牌号" maxLength={200} /></label>
            </div>
            <button type="button" className="amway-primary-button" onClick={submit} disabled={add.isPending}>{add.isPending ? "保存中…" : "保存地址"}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
