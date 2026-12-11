'use client';
import { useState, useTransition } from 'react';
import { Button, Checkbox, Form, Input, InputNumber, Segmented, Select } from 'antd';
import { WhatsAppOutlined, PhoneOutlined, CheckOutlined, EnvironmentOutlined } from '@ant-design/icons';
import { motion } from 'motion/react';
import { Aurora } from '@/components/fx';
import { submitEnquiry } from './actions';

const PROPS = ['Kamla Nagar', 'Hudson Lane', 'GTB Nagar', 'Vijay Nagar', 'Mukherjee Nagar', 'Shakti Nagar', 'Malka Ganj', 'Outram Lines'];

export default function EnquiryForm({ src, property, utm }: { src?: string; property?: string; utm: Record<string, string | undefined> }) {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const qr = src === 'qr';
  const atProp = PROPS.find(p => p.toLowerCase() === (property ?? '').toLowerCase());

  const submit = (v: Record<string, unknown>) => start(async () => {
    setError(null);
    const r = await submitEnquiry({ ...(v as Parameters<typeof submitEnquiry>[0]), src, ...utm });
    if (r.ok) setDone(r.name); else setError(r.error);
  });

  return (
    <main className="min-h-screen bg-canvas p-3 lg:p-4">
      <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-3 lg:grid-cols-[1fr_520px]">
        <section className="relative flex min-h-[300px] flex-col overflow-hidden rounded-[32px] bg-[#fff1cf] p-8 lg:min-h-[calc(100vh-32px)] lg:p-12">
          <Aurora />
          <div className="relative flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-[12px] bg-ink font-display text-[24px] text-lime">n</span>
            <span className="text-[16px] font-semibold">North Campus Stays</span>
          </div>
          <div className="relative mt-auto pt-10">
            {qr && atProp && <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-medium text-white"><EnvironmentOutlined /> You&apos;re at {atProp}</span>}
            <h1 className="font-display text-[48px] leading-[0.98] lg:text-[72px]">A room near campus, <em className="italic">sorted in minutes.</em></h1>
            <p className="mt-4 max-w-[440px] text-[16px] text-ink-2">8 PGs around North Campus with meals, Wi-Fi and housekeeping. Share a few details and we&apos;ll WhatsApp you rooms and prices right away.</p>
            <div className="mt-6 flex flex-wrap gap-2 text-[13px]">
              <span className="rounded-full bg-white/70 px-3 py-1.5 backdrop-blur"><WhatsAppOutlined className="text-wa" /> Details on WhatsApp in under a minute</span>
              <span className="rounded-full bg-white/70 px-3 py-1.5 backdrop-blur"><PhoneOutlined /> A quick call to book your visit</span>
            </div>
          </div>
        </section>

        <section className="rounded-[32px] bg-panel p-7 shadow-card lg:p-9">
          {done !== null ? (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex h-full flex-col items-center justify-center py-16 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-lime text-[28px] text-lime-deep"><CheckOutlined /></span>
              <h2 className="mt-5 font-display text-[40px] leading-tight">Thanks{done ? `, ${done}` : ''}!</h2>
              <p className="mt-2 max-w-[340px] text-[15px] text-muted">Check WhatsApp: we&apos;ve sent rooms, prices and the location. Our assistant will call you in a few minutes to book a visit.</p>
              <Button className="mt-6" onClick={() => setDone(null)}>Send another enquiry</Button>
            </motion.div>
          ) : (
            <>
              <h2 className="font-display text-[34px] leading-tight">Tell us what you need</h2>
              <p className="mb-6 text-[14px] text-muted">Takes 30 seconds. No spam: reply STOP any time.</p>
              <Form layout="vertical" requiredMark={false} onFinish={submit} size="large"
                initialValues={{ stayFor: 'Student', roomPref: 'Twin sharing', property: atProp, consent: true }}>
                <Form.Item name="website" hidden><Input tabIndex={-1} autoComplete="off" /></Form.Item>
                <Form.Item name="name" label="Your name" rules={[{ required: true, message: 'Enter your name' }]}><Input placeholder="Full name" autoComplete="name" /></Form.Item>
                <Form.Item name="phone" label="WhatsApp number" rules={[{ required: true, pattern: /^\D*(\d\D*){10,12}$/, message: 'Enter a 10-digit mobile number' }]}><Input prefix={<span className="text-muted">+91</span>} inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" /></Form.Item>
                <Form.Item name="stayFor" label="The room is for"><Segmented block options={['Student', 'Parent', 'Working professional']} /></Form.Item>
                <Form.Item name="property" label="Preferred area"><Select allowClear placeholder="Not sure yet" options={PROPS.map(p => ({ value: p, label: p }))} /></Form.Item>
                <Form.Item name="roomPref" label="Room type"><Segmented block options={['Single', 'Twin sharing', 'Triple sharing']} /></Form.Item>
                <div className="grid grid-cols-2 gap-3">
                  <Form.Item name="budget" label="Budget / month"><InputNumber className="!w-full" prefix="₹" min={3000} max={60000} step={500} placeholder="15,000" /></Form.Item>
                  <Form.Item name="moveIn" label="Move-in"><Select allowClear placeholder="When?" options={['Immediately', 'This month', 'Next month', 'Next semester'].map(m => ({ value: m, label: m }))} /></Form.Item>
                </div>
                <Form.Item name="consent" valuePropName="checked">
                  <Checkbox className="text-[13px]">I agree to be contacted on WhatsApp and by phone about rooms. Calls may be recorded for quality. <a href="#" className="underline">Privacy notice v1.0</a></Checkbox>
                </Form.Item>
                {error && <p className="mb-3 text-[13px] text-coral">{error}</p>}
                <Button type="primary" htmlType="submit" block loading={pending}>Get rooms on WhatsApp</Button>
              </Form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
