'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { api, AuthError } from '@/lib/apiClient';
import { useAuthStore } from '@/stores/authStore';
import type { User, Organization, Workspace } from '@/types/entities';

const schema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
});

type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const { setTokens, setUser } = useAuthStore();
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setError('');
    try {
      const tokens = await api.post<{
        access_token: string;
        refresh_token: string;
      }>('/v1/auth/token', data);
      setTokens(tokens.access_token, tokens.refresh_token);
      document.cookie = `access_token=${tokens.access_token}; path=/; SameSite=Lax`;
      const user = await api.get<User>('/v1/auth/me');
      setUser(user);

      try {
        const orgs = await api.get<Organization[]>('/v1/orgs');
        if (Array.isArray(orgs) && orgs.length > 0) {
          const org = orgs[0];
          const workspaces = await api.get<Workspace[]>(`/v1/orgs/${org.id}/workspaces`);
          const workspace = Array.isArray(workspaces) && workspaces.length > 0
            ? workspaces[0]
            : { slug: 'default' };
          router.push(`/${org.slug}/${workspace.slug}`);
          return;
        }
      } catch {
        // fall through to default redirect
      }

      router.push('/');
    } catch (err) {
      if (err instanceof AuthError) {
        setError('Email hoặc mật khẩu không đúng');
      } else {
        setError('Lỗi hệ thống, vui lòng thử lại');
      }
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-white text-2xl font-bold">AI</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Tekverse AI Platform
          </h1>
          <p className="text-gray-500 mt-1">Đăng nhập vào tài khoản của bạn</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              {...register('email')}
              type="email"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              placeholder="you@company.com"
            />
            {errors.email && (
              <p className="text-red-500 text-xs mt-1">
                {errors.email.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Mật khẩu
            </label>
            <input
              {...register('password')}
              type="password"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="text-red-500 text-xs mt-1">
                {errors.password.message}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-blue-600 text-white py-2.5 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 mt-6">
          Chưa có tài khoản?{' '}
          <a
            href="/register"
            className="text-blue-600 hover:underline font-medium"
          >
            Đăng ký ngay
          </a>
        </p>
      </div>
    </div>
  );
}
