import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Briefcase, Building2, Mail, Save, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button, Field, Loading, PageShell, TopBar, inputStyle } from "./WangkaUi";
import { WK, wkPath } from "./wangka-theme";
import { WangkaAvatarUploader } from "./WangkaAvatarUploader";

function maskedPhone(phone: string) {
  if (!phone) return "未绑定手机号";
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

export function WangkaProfileEditPage() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, {
    staleTime: 0,
    refetchOnMount: "always",
    retry: 1,
  });
  const [initialized, setInitialized] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    company: "",
    business: "",
  });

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
      await Promise.all([
        utils.auth.me.invalidate(),
        utils.wangka.myContext.invalidate(),
      ]);
      toast.success("个人信息已保存，全站同步");
      navigate(wkPath("/me"));
    },
    onError: (error) => toast.error(error.message || "保存失败，请稍后再试"),
  });

  const handleSave = () => {
    const name = form.name.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    if (!name) {
      toast.error("请输入昵称");
      return;
    }
    if (phone && !/^1\d{10}$/.test(phone)) {
      toast.error("请输入 11 位手机号");
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("请输入正确的邮箱地址");
      return;
    }
    save.mutate({
      name,
      phone: phone || undefined,
      email: email || undefined,
      company: form.company.trim() || undefined,
      business: form.business.trim() || undefined,
    });
  };

  const loadFailed = me.isError || (!me.isLoading && !me.data);

  if (me.isLoading || (!initialized && !loadFailed)) {
    return (
      <PageShell>
        <TopBar title="编辑个人信息" back={() => navigate(wkPath("/me"))} />
        <Loading text="正在读取账号资料…" />
      </PageShell>
    );
  }

  if (loadFailed) {
    return (
      <PageShell>
        <TopBar title="编辑个人信息" back={() => navigate(wkPath("/me"))} />
        <div className="px-4 pt-10 text-center">
          <div className="text-[14px] font-semibold" style={{ color: WK.ink }}>账号资料读取失败</div>
          <p className="mt-2 text-[11px] leading-5" style={{ color: WK.muted }}>
            登录状态可能已失效，请返回“我的”页面重新登录后再试。
          </p>
          <Button className="mt-5 w-full" onClick={() => navigate(wkPath("/me"))}>
            返回我的
          </Button>
        </div>
      </PageShell>
    );
  }

  const user = me.data as any;

  return (
    <PageShell className="pb-10">
      <TopBar title="编辑个人信息" back={() => navigate(wkPath("/me"))} />
      <main className="space-y-3 px-4 pt-2">
        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex items-center gap-4">
            <WangkaAvatarUploader
              avatarUrl={user?.avatar}
              name={form.name || user?.name}
              size={72}
              className="border-2 border-white shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-bold" style={{ color: WK.ink }}>
                {form.name || "旺咔会员"}
              </div>
              <div className="mt-1 text-[11px]" style={{ color: WK.muted }}>
                {form.phone ? `已绑定 ${maskedPhone(form.phone)}` : "未绑定手机号"}
              </div>
              <div className="mt-1 text-[10px] leading-4" style={{ color: WK.subtle }}>
                点击头像可上传照片，头像全站通用
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-[22px] p-4" style={{ background: WK.paper }}>
          <Field label="昵称">
            <div className="relative">
              <UserRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: WK.subtle }} />
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="请输入昵称"
                maxLength={40}
                style={{ ...inputStyle, paddingLeft: 36 }}
              />
            </div>
          </Field>

          <Field label="手机号" hint="绑定后可用于登录和找回账号，请填写 11 位手机号">
            <div className="relative">
              <Smartphone size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: WK.subtle }} />
              <input
                value={form.phone}
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value.replace(/[^\d]/g, "").slice(0, 11) }))}
                placeholder="请输入手机号码"
                inputMode="tel"
                autoComplete="tel"
                style={{ ...inputStyle, paddingLeft: 36 }}
              />
            </div>
          </Field>

          <Field label="邮箱">
            <div className="relative">
              <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: WK.subtle }} />
              <input
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                placeholder="用于接收账本备份（选填）"
                type="email"
                autoComplete="email"
                style={{ ...inputStyle, paddingLeft: 36 }}
              />
            </div>
          </Field>

          <Field label="公司">
            <div className="relative">
              <Building2 size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: WK.subtle }} />
              <input
                value={form.company}
                onChange={(event) => setForm((current) => ({ ...current, company: event.target.value }))}
                placeholder="请输入公司名称（选填）"
                maxLength={80}
                style={{ ...inputStyle, paddingLeft: 36 }}
              />
            </div>
          </Field>

          <Field label="主营业务">
            <div className="relative">
              <Briefcase size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: WK.subtle }} />
              <input
                value={form.business}
                onChange={(event) => setForm((current) => ({ ...current, business: event.target.value }))}
                placeholder="请输入主营业务（选填）"
                maxLength={80}
                style={{ ...inputStyle, paddingLeft: 36 }}
              />
            </div>
          </Field>
        </section>

        <div className="flex items-start gap-2 rounded-[18px] px-4 py-3 text-[11px] leading-5" style={{ background: WK.primarySoft, color: WK.muted }}>
          <ShieldCheck size={15} className="mt-0.5 shrink-0" style={{ color: WK.primary }} />
          <span>资料保存在全局账号，旺咔、麦动和其他版本会同步显示。手机号绑定后可用于登录和找回账号。</span>
        </div>

        <Button className="w-full" loading={save.isPending} onClick={handleSave}>
          <Save size={15} /> 保存个人信息
        </Button>
      </main>
    </PageShell>
  );
}
