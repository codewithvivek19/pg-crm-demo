'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { App, Button, Checkbox, Col, Form, Input, InputNumber, Modal, Row, Segmented, Select } from 'antd';
import { ThunderboltOutlined, WhatsAppOutlined, PhoneOutlined, ExperimentOutlined } from '@ant-design/icons';
import { createLeadAction } from '@/app/actions/leads';
import { SOURCES, type RoomType, type Source, type StayFor } from '@/lib/types';

const PROPS = ['Kamla Nagar', 'Hudson Lane', 'GTB Nagar', 'Vijay Nagar', 'Mukherjee Nagar', 'Shakti Nagar', 'Malka Ganj', 'Outram Lines'];
const MOVE_IN = ['Immediately', 'This month', 'Next month', 'Next semester'];
type Values = { name: string; phone: string; source: Source; property?: string; stayFor: StayFor; roomPref: RoomType; budget?: number; moveIn?: string; college?: string; consent: boolean };

const SAMPLES = [
  { name: 'Riya Malhotra', college: 'Hindu College', property: 'Kamla Nagar', budget: 15000, roomPref: 'Twin sharing' as RoomType, source: 'Meta Ads' as Source },
  { name: 'Aarav Sethi', college: 'SRCC', property: 'Hudson Lane', budget: 18000, roomPref: 'Single' as RoomType, source: 'Google Ads' as Source },
  { name: 'Tanvi Khanna', college: 'Miranda House', property: 'Shakti Nagar', budget: 14000, roomPref: 'Twin sharing' as RoomType, source: 'Website' as Source },
];

export default function NewLeadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [form] = Form.useForm<Values>();
  const { message } = App.useApp();
  const router = useRouter();
  const [pending, start] = useTransition();

  const fillSample = () => {
    const s = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
    form.setFieldsValue({ ...s, phone: '98' + String(Math.floor(10_000_000 + Math.random() * 89_999_999)), stayFor: 'Student', moveIn: 'Next month', consent: true });
  };

  const submit = (v: Values) => start(async () => {
    const r = await createLeadAction({ ...v, budget: v.budget ?? null });
    if (!r.ok) { message.error(r.error); return; }
    message.success(r.merged ? 'This number was already a lead. Opened their record.' : 'Lead created. Watch the automation run.');
    form.resetFields();
    onClose();
    router.push(`/leads/${r.id}`);
  });

  return (
    <Modal open={open} onCancel={onClose} footer={null} width={640} destroyOnHidden
      title={<div><div className="font-display text-[30px] font-normal leading-tight">New lead</div><div className="text-[13px] font-normal text-muted">Same fields as the enquiry form. Duplicates merge on phone number.</div></div>}>
      <div className="mb-5 mt-3 flex flex-wrap items-center gap-2 rounded-[18px] bg-lime-soft p-3 text-[13px] text-ink-2">
        <ThunderboltOutlined className="text-lime-deep" /> What happens next:
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5"><WhatsAppOutlined className="text-wa" /> WhatsApp in ~3 s</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5"><PhoneOutlined /> AI call in ~10 s</span>
      </div>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={submit}
        initialValues={{ source: 'Manual', stayFor: 'Student', roomPref: 'Twin sharing', consent: true }}>
        <Row gutter={14}>
          <Col xs={24} sm={12}><Form.Item name="name" label="Full name" rules={[{ required: true, message: 'Enter a name' }]}><Input placeholder="e.g. Riya Malhotra" /></Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item name="phone" label="Mobile number" rules={[{ required: true, pattern: /^\D*(\d\D*){10,12}$/, message: 'Enter a 10-digit mobile number' }]}><Input prefix={<span className="text-muted">+91</span>} inputMode="tel" placeholder="98xxxxxxxx" /></Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item name="source" label="Source"><Select options={SOURCES.map(s => ({ value: s, label: s }))} /></Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item name="property" label="Property"><Select allowClear placeholder="Not sure yet" options={PROPS.map(p => ({ value: p, label: p }))} /></Form.Item></Col>
          <Col xs={24}><Form.Item name="stayFor" label="Room is for"><Segmented block options={['Student', 'Parent', 'Working professional']} /></Form.Item></Col>
          <Col xs={24}><Form.Item name="roomPref" label="Room type"><Segmented block options={['Single', 'Twin sharing', 'Triple sharing']} /></Form.Item></Col>
          <Col xs={24} sm={8}><Form.Item name="budget" label="Budget / month"><InputNumber className="!w-full" prefix="₹" min={3000} max={60000} step={500} placeholder="15,000" /></Form.Item></Col>
          <Col xs={24} sm={8}><Form.Item name="moveIn" label="Move-in"><Select allowClear options={MOVE_IN.map(m => ({ value: m, label: m }))} /></Form.Item></Col>
          <Col xs={24} sm={8}><Form.Item name="college" label="College / work"><Input placeholder="Hindu College" /></Form.Item></Col>
        </Row>
        <Form.Item name="consent" valuePropName="checked" className="!mb-5">
          <Checkbox>Lead agreed to be contacted on WhatsApp and by phone (consent is recorded with time and notice version)</Checkbox>
        </Form.Item>
        <div className="flex items-center justify-between gap-2">
          <Button icon={<ExperimentOutlined />} onClick={fillSample}>Fill sample lead</Button>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={pending}>Create lead</Button>
          </div>
        </div>
      </Form>
    </Modal>
  );
}
