import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Briefcase, Building2, Mail, Save, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { AmwayAvatarUploader } from "./AmwayAvatarUploader";
import "./amway-account.css";

export default function AmwayProfileEdit() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { staleTime: 0, refetchOnMount: "always", retry: 1 });
  const [initialized, setInitialized] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", company: "", business: "" });

  useEffect(() => {
    if (initialized || !me.data) return;
    const user = me.data as any;
    setForm({
      name: user.name || "",
      phone: user.phone || "",
      email: user.email || "",
      company: user.company || "",
      business: user.business || "",
    });
    setInitialized(true);
  }, [initialized, me.data]);

  const save = trpc.auth.updateProfile.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      toast.success("个人信息已保存，全站同步");
      navigate("/p/proj_6nbd4c/me");
    },
    onError: (error) => toast.error(error.message || "保存失败，请稍后再试"),
  });

  const handleSave = () => {
    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    if (!name) return toast.error("请输入昵称");
    if (phone && !/^1\d{10}$/.test(phone)) return toast.error("请输入 11 位手机号");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast.error("请输入正确的邮箱地址");
    save.mutate({
      name,
      phone: phone || undefined,
      email: email || undefined,
      company: form.company.trim() || undefined,
      business: form.business.trim() || undefined,
    });
  };

  const user = me.data as any;

  return (
    <div className="amway-account-page">
      <header className="amway-account-topbar">
        <button type="button" onClick={() => navigate("/p/proj_6nbd4c/me")} aria-label="返回我的"><ArrowLeft /></button>
        <span>编辑个人信息</span>
        <span className="amway-topbar-spacer" />
      </header>
      <main className="amway-account-main">
        {me.isLoading || !initialized ? <p className="amway-muted">正在读取账号资料…</p> : null}
        {!me.isLoading && !me.data ? (
          <section className="amway-card amway-empty-cart">
            <p>账号资料读取失败，登录状态可能已失效。</p>
            <button type="button" onClick={() => navigate("/p/proj_6nbd4c/me")}>返回我的</button>
          </section>
        ) : null}
        {user ? (
          <>
            <section className="amway-card amway-edit-head">
              <AmwayAvatarUploader avatarUrl={user.avatar} name={form.name || user.name} size={76} />
              <div>
                <strong>{form.name || "安利会员"}</strong>
                <span>点击头像可裁剪并上传，头像全站通用</span>
              </div>
            </section>

            <section className="amway-card amway-form-card">
              <Field icon={<UserRound />} label="昵称">
                <input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="请输入昵称" maxLength={40} />
              </Field>
              <Field icon={<Smartphone />} label="手机号">
                <input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value.replace(/[^\d]/g, "").slice(0, 11) }))} placeholder="请输入 11 位手机号" inputMode="tel" />
              </Field>
              <Field icon={<Mail />} label="邮箱">
                <input value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} placeholder="用于接收通知（选填）" type="email" />
              </Field>
              <Field icon={<Building2 />} label="公司">
                <input value={form.company} onChange={(event) => setForm((current) => ({ ...current, company: event.target.value }))} placeholder="请输入公司名称（选填）" maxLength={80} />
              </Field>
              <Field icon={<Briefcase />} label="主营业务">
                <input value={form.business} onChange={(event) => setForm((current) => ({ ...current, business: event.target.value }))} placeholder="请输入主营业务（选填）" maxLength={80} />
              </Field>
            </section>

            <div className="amway-form-note"><ShieldCheck /> 资料保存在全局账号，米伴、麦动和链上安利会同步显示。</div>
            <button type="button" className="amway-primary-button" onClick={handleSave} disabled={save.isPending}>
              <Save /> {save.isPending ? "保存中…" : "保存个人信息"}
            </button>
          </>
        ) : null}
      </main>
    </div>
  );
}

function Field({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <label className="amway-form-field">
      <span>{label}</span>
      <div>{icon}{children}</div>
    </label>
  );
}
