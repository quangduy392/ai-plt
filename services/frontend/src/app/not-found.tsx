import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-gray-200">404</h1>
        <p className="text-gray-600 mt-4">Trang không tồn tại</p>
        <Link href="/" className="mt-6 inline-block text-blue-600 hover:underline">
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}
