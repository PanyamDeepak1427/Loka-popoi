import { NextResponse } from 'next/server';
import { getAllModelHealth, getRecentRoutingEvents } from '@/services/model-gateway/health';

export async function GET() {
  return NextResponse.json({
    models: getAllModelHealth(),
    events: getRecentRoutingEvents(25),
    timestamp: new Date().toISOString(),
  });
}
