'use client';
import { useState, useTransition } from 'react';
import { Button, Input } from 'antd';
import { CrownOutlined, TeamOutlined, PhoneOutlined, SafetyOutlined, ArrowRightOutlined, WhatsAppOutlined, CheckOutlined } from '@ant-design/icons';
import { motion } from 'motion/react';
import { loginAsDemo } from '@/app/actions/auth';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Aurora, LiveDot, TextStream, Waveform } from '@/components/fx';

const ROLE_CARDS: { role: Role; icon: React.ReactNode; title: string; text: string; bg: string }[] = [
  { role: 'Owner', icon: <CrownOutlined />, title: 'Owner', text: 'Everything, all 8 properties', bg: 'bg-lime' },
  { role: 'Manager', icon: <TeamOutlined />, title: 'Manager', text: 'Pipeline, staff, tenants', bg: 'bg-lilac' },
  { role: 'Calling staff', icon: <PhoneOutlined />, title: 'Calling staff', text: 'Only their 4 properties', bg: 'bg-sky' },
  { role: 'Warden', icon: <SafetyOutlined />, title: 'Warden', text: 'Log walk-in visitors', bg: 'bg-sun' },
];

export default function LoginForm() {
  const [role, setRole] = useState<Role>('Owner');
  const [pending, start] = useTransition();
  const submit = () => start(async () => { const fd = new FormData(); fd.set('role', role); await loginAsDemo(fd); });

  return (
    <main className="min-h-screen bg-canvas p-3 lg:p-4">
      <div className="grid min-h-[calc(100vh-32px)] grid-cols-1 gap-3 lg:grid-cols-[1.15fr_1fr]">
        <section className="relative flex flex-col overflow-hidden rounded-[32px] bg-[#fff1cf] p-8 lg:p-12">
          <Aurora />
          <div className="relative flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-[12px] bg-ink font-display text-[24px] text-lime">n</span>
            <span className="text-[16px] font-semibold">North Campus Stays</span>
            <span className="ml-2 rounded-full bg-white/60 px-2.5 py-0.5 text-xs text-ink-2 backdrop-blur">Lead CRM</span>
          </div>

          <div className="relative mt-12 lg:mt-auto">
            <h1 className="font-display text-[52px] leading-[0.95] tracking-tight lg:text-[84px]">Every enquiry,<br /><em className="italic">answered in a minute.</em></h1>
            <p className="mt-5 max-w-[480px] text-[16px] text-ink-2">One CRM for all 8 PGs: leads from every ad and portal, an instant WhatsApp reply, and an AI voice agent that calls in Hinglish and books the visit.</p>
          </div>

          <div className="relative mt-10 hidden gap-3 md:flex">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="w-[300px] animate-float rounded-[22px] bg-white/80 p-4 shadow-float backdrop-blur-xl">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[#0b6b3a]"><WhatsAppOutlined className="text-wa" /> WhatsApp · 4 s after enquiry</div>
              <div className="mt-2 rounded-[14px] rounded-tr-[4px] bg-[#d9fdd3] px-3 py-2 text-[13px] leading-snug">
                <TextStream text="Hi Riya 👋 Thanks for your enquiry! Twin sharing at Kamla Nagar is ₹14,500–₹16,500 with meals and Wi-Fi." />
                <div className="mt-1 flex justify-end text-[10px] text-[#34b7f1]"><CheckOutlined /><CheckOutlined className="-ml-[7px]" /></div>
              </div>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="w-[250px] animate-float self-end rounded-[22px] bg-ink p-4 text-white shadow-float [animation-delay:-3s]">
              <div className="flex items-center gap-2 text-[12px] text-white/60"><LiveDot color="#d7f36a" className="size-2" /> AI calling Riya · 0:42</div>
              <Waveform active bars={22} color="#d7f36a" className="mt-3 h-7" />
              <div className="mt-3 rounded-[12px] bg-lime px-3 py-1.5 text-[12.5px] font-medium text-ink">Visit booked · tomorrow 5 pm</div>
            </motion.div>
          </div>
        </section>

        <section className="flex items-center justify-center rounded-[32px] bg-panel p-6 shadow-card lg:p-12">
          <div className="w-full max-w-[440px]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sun-soft px-3 py-1 text-xs font-medium text-[#7a5200]">Demo workspace · sample data</span>
            <h2 className="mt-4 font-display text-[44px] leading-none">Welcome back</h2>
            <p className="mt-2 text-[14.5px] text-muted">The demo login is filled in. Pick who you want to be and continue.</p>

            <div className="mt-7 space-y-3">
              <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-muted">Email</span><Input size="large" value="owner@demo.pg" readOnly /></label>
              <label className="block"><span className="mb-1 block text-[12.5px] font-medium text-muted">Password</span><Input.Password size="large" value="demo1234" readOnly /></label>
            </div>

            <div className="mt-6 mb-2 text-[12.5px] font-medium text-muted">Sign in as</div>
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup">
              {ROLE_CARDS.map(r => (
                <button key={r.role} type="button" role="radio" aria-checked={role === r.role} onClick={() => setRole(r.role)}
                  className={cn('relative rounded-[18px] border-2 p-3 text-left transition-all', role === r.role ? 'border-ink bg-white shadow-card' : 'border-transparent bg-soft hover:bg-white')}>
                  <span className={cn('flex size-8 items-center justify-center rounded-full text-[14px]', r.bg)}>{r.icon}</span>
                  <span className="mt-2 block text-[14px] font-semibold">{r.title}</span>
                  <span className="block text-[12px] text-muted">{r.text}</span>
                  {role === r.role && <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-ink text-[10px] text-lime"><CheckOutlined /></span>}
                </button>
              ))}
            </div>

            <Button type="primary" size="large" block className="mt-6 !h-12" loading={pending} onClick={submit}>
              Continue as {role === 'Warden' ? 'warden' : role.toLowerCase()} <ArrowRightOutlined />
            </Button>
            <p className="mt-4 text-center text-[12.5px] text-muted">You can switch role any time from the sidebar.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
