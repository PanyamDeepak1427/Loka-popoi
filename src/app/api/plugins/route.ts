import { NextResponse } from 'next/server';
import { getBuiltinPlugins } from '@/services/plugins/registry';

export async function GET() {
  return NextResponse.json({
    marketplace: 'popoi-plugins-official',
    plugins: getBuiltinPlugins(),
  });
}
