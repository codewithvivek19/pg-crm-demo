'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { App, Button, Checkbox, Col, Empty, Form, Input, Radio, Row, Typography } from 'antd';
import { UserAddOutlined } from '@ant-design/icons';
import { logVisitor } from '@/app/actions/guard';
import { PageHeader } from './AppShell';
import { Panel } from './leadUi';

type Values = { name: string; phone: string; visitingFor: string; consent: boolean };

export default function GuardDesk({ property, today }: { property: string; today: { id: string; name: string; at: string }[] }) {
  const [form] = Form.useForm<Values>();
  const { message } = App.useApp();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);

  const submit = (v: Values) => start(async () => {
    const r = await logVisitor({ ...v, consent: !!v.consent });
    if (!r.ok) { message.error(r.error); return; }
    setDone(r.merged ? `${r.name} was already a lead. The walk-in is added to their record.` : `${r.name} is checked in at ${r.property}. The team will send room details on WhatsApp.`);
    form.resetFields();
    router.refresh();
  });

  return (
    <>
      <PageHeader title="Guard desk" subtitle={`${property} · for visitors who don't scan the QR code`} />
      <Row gutter={[16, 16]}>
        <Col xs={24} md={14}>
          <Panel title="Log a visitor"><div className="px-5 pb-5">
            {done && <div className="mb-4 rounded-[14px] bg-lime-soft px-4 py-3 text-[14px] font-medium text-lime-deep">{done}</div>}
            <Form form={form} layout="vertical" size="large" onFinish={submit} initialValues={{ visitingFor: 'Student', consent: true }}>
              <Form.Item name="name" label="Visitor name" rules={[{ required: true, message: 'Enter the visitor name' }]}>
                <Input placeholder="e.g. Priya Singh" autoComplete="off" />
              </Form.Item>
              <Form.Item name="phone" label="Mobile number" rules={[{ required: true, pattern: /^\D*(\d\D*){10,12}$/, message: 'Enter a 10-digit mobile number' }]}>
                <Input inputMode="tel" placeholder="98xxxxxxxx" />
              </Form.Item>
              <Form.Item name="visitingFor" label="Room is for">
                <Radio.Group optionType="button" buttonStyle="solid" options={['Student', 'Parent', 'Working professional']} />
              </Form.Item>
              <Form.Item name="consent" valuePropName="checked">
                <Checkbox>Visitor agrees to be contacted on WhatsApp and phone</Checkbox>
              </Form.Item>
              <Button type="primary" htmlType="submit" icon={<UserAddOutlined />} loading={pending} block>Check in visitor</Button>
            </Form>
          </div></Panel>
        </Col>
        <Col xs={24} md={10}>
          <Panel title={`Walk-ins today (${today.length})`}><div className="px-5 pb-4">
            {today.length === 0 ? <Empty description="No walk-ins yet today" /> : today.map(v => (
              <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #f0f0f0' }}>
                <span>{v.name}</span>
                <Typography.Text type="secondary">{new Date(v.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</Typography.Text>
              </div>
            ))}
          </div></Panel>
        </Col>
      </Row>
    </>
  );
}
