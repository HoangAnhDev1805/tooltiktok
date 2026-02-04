import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // Public paths that don't require authentication
  const publicPaths = ['/login', '/api/auth/register', '/api/admin/login'];
  
  // Check if current path is public
  const isPublicPath = publicPaths.some(path => pathname.startsWith(path));
  
  // API paths that require device token (not admin cookie)
  const deviceApiPaths = ['/api/ids', '/api/device'];
  const isDeviceApi = deviceApiPaths.some(path => pathname.startsWith(path));
  
  // Skip middleware for device APIs (they handle their own auth)
  if (isDeviceApi) {
    return NextResponse.next();
  }
  
  // Skip middleware for public paths
  if (isPublicPath) {
    return NextResponse.next();
  }
  
  // Skip middleware for static files and Next.js internals
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }
  
  // Check for admin token
  const adminToken = request.cookies.get('admin_token')?.value;
  
  // If no admin token and trying to access protected page, redirect to login
  if (!adminToken && (pathname === '/' || pathname.startsWith('/dashboard'))) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
