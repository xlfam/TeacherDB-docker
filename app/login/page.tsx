import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "../../components/LoginForm";
import { loginEnabled, safeNextPath, sessionFromCookieHeader } from "../../lib/auth";
import "./login.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "登录 · 拣题",
  description: "登录拣题教师智能工作台。",
  robots: { index: false, follow: false },
};

function BrandMark() {
  return (
    <span className="login-brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 6.5c-2.1-1.6-4.6-2.2-7.5-2v14c2.9-.2 5.4.4 7.5 2 2.1-1.6 4.6-2.2 7.5-2v-14c-2.9-.2-5.4.4-7.5 2Z" />
        <path d="M12 6.5v14" />
      </svg>
    </span>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!loginEnabled()) redirect("/");

  const query = await searchParams;
  const next = safeNextPath(query.next);
  const requestHeaders = await headers();
  if (sessionFromCookieHeader(requestHeaders.get("cookie"))) redirect(next);

  return (
    <main className="login-page">
      <div className="login-shell">
        <section className="login-story" aria-label="拣题产品介绍">
          <div className="login-story-top">
            <BrandMark />
            <span>
              <strong>拣题</strong>
              <small>教师智能工作台</small>
            </span>
          </div>

          <div className="login-story-copy">
            <p className="login-story-kicker">拣题 · 高中数学备课</p>
            <h1>一句话，<br />生成<em>专属讲义</em>与试卷。</h1>
            <p className="login-story-lead">面向老师 · 学生 · 家长</p>
            <p>从已审核题库选题。可以为学生或班级备课，也可以直接开始。</p>
            <div className="login-story-points" aria-hidden="true">
              <span>结构化题库</span>
              <span>智能组卷</span>
              <span>讲义与作业</span>
            </div>
          </div>

          <div className="login-story-foot">
            <span>从原卷到题库 · 出题 · 批改 · 教学分析</span>
            <span>TeacherDB</span>
          </div>
        </section>

        <section className="login-panel">
          <div className="login-panel-inner">
            <div className="login-mobile-brand">
              <BrandMark />
              <span><strong>拣题</strong><small>教师智能工作台</small></span>
            </div>
            <p className="login-eyebrow">教师智能工作台</p>
            <h2>登录</h2>
            <p className="login-subtitle">账号密码登录</p>
            <LoginForm next={next} />
            <p className="login-note">登录账号由管理员在部署配置中提供。</p>
          </div>
          <div className="login-footer">拣题 · 教师智能工作台</div>
        </section>
      </div>
    </main>
  );
}
