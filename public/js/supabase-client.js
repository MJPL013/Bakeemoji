import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://mkqlkroarijipojbvuoo.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rcWxrcm9hcmlqaXBvamJ2dW9vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyMDgwOTgsImV4cCI6MjA4Nzc4NDA5OH0.PWV3tf4JVSdO-d7h3A4cxMRuZFeVSbbigi2y61U8Zcw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
