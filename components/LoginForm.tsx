"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";

export function LoginForm({ next }: { next: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!username.trim() || !password) {
      setError("请输入账号和密码");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "登录失败，请稍后重试");
        return;
      }
      window.location.assign(next);
    } catch {
      setError("无法连接服务器，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <div className="login-field">
        <label htmlFor="login-username">账号</label>
        <div className="login-input-wrap">
          <UserRound size={17} aria-hidden="true" />
          <input
            id="login-username"
            name="username"
            className="login-input"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="请输入账号"
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
            spellCheck={false}
            disabled={submitting}
          />
        </div>
      </div>

      <div className="login-field">
        <label htmlFor="login-password">密码</label>
        <div className="login-input-wrap">
          <LockKeyhole size={17} aria-hidden="true" />
          <input
            id="login-password"
            name="password"
            className="login-input"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="请输入密码"
            autoComplete="current-password"
            disabled={submitting}
          />
          <button
            type="button"
            className="login-password-toggle"
            aria-label={showPassword ? "隐藏密码" : "显示密码"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {error && <p className="login-error" role="alert">{error}</p>}

      <button type="submit" className="login-submit" disabled={submitting}>
        {submitting ? <LoaderCircle className="login-spin" size={18} aria-hidden="true" /> : null}
        {submitting ? "登录中…" : "登录"}
        {!submitting && <ArrowRight size={17} aria-hidden="true" />}
      </button>
    </form>
  );
}
