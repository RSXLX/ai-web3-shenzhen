"use client";
import React, { useEffect, useState } from "react";
import { Form, Input, InputNumber, Select, Button, Alert, Typography, Space } from "antd";
import apiClient from "../../../lib/apiClient";
import { formatDateTime } from "@/lib/utils";

export default function Page() {
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [disableAuto, setDisableAuto] = useState(false);

  const appendLog = (m: string) => setLogs((prev) => [...prev, `${formatDateTime(new Date())} ${m}`]);
  useEffect(() => {
    const h = (e: any) => {
      const d = e?.detail || {};
      const t = formatDateTime(d.ts || Date.now());
      const phase = d.phase ? `[${d.phase}]` : '';
      const msg = `${t} ${phase} ${JSON.stringify(d)}`;
      setLogs((prev) => [...prev.slice(-500), msg]);
    };
    if (typeof window !== 'undefined') window.addEventListener('x402-log', h as any);
    return () => { if (typeof window !== 'undefined') window.removeEventListener('x402-log', h as any); };
  }, []);

  const onFinish = async (values: any) => {
    setLoading(true);
    setLogs([]);
    setResult(null);
    setError(null);
    try {
      appendLog("start request");
      const body = {
        gateway: "x402",
        market_address: values.market_address,
        selected_team: Number(values.selected_team),
        amount: Number(values.amount),
        multiplier_bps: 10000,
        wallet_address: values.wallet_address,
        currency: values.currency,
        network: values.network,
        idempotency_key: `dev-${Date.now()}`,
      };
      const headers = disableAuto ? { "x-no-402-auto": "true" } : undefined;
      const resp = await apiClient.post("/api/v1/compat/positions", body, { headers });
      appendLog("request finished");
      setResult(resp);
    } catch (e: any) {
      setError(e?.message || String(e));
      appendLog(`error ${e?.message || e}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 800, margin: "24px auto", padding: 24 }}>
      <Space direction="vertical" size="large" style={{ width: "100%" }}>
        <Typography.Title level={3}>x402 自动闭环测试</Typography.Title>
        <Form layout="vertical" initialValues={{ amount: 1, currency: "USDC", network: "ethereum-sepolia", selected_team: 1, market_address: "DEV-MKT", wallet_address: process.env.NEXT_PUBLIC_WALLET_ADDRESS || "0x0000000000000000000000000000000000000000" }} onFinish={onFinish}>
          <Form.Item name="amount" label="amount" rules={[{ required: true }]}>
            <InputNumber style={{ width: "100%" }} min={0.000001} step={0.000001} />
          </Form.Item>
          <Form.Item name="currency" label="currency" rules={[{ required: true }]}>
            <Select options={[{ value: "USDC", label: "USDC" }]} />
          </Form.Item>
          <Form.Item name="network" label="network" rules={[{ required: true }]}> 
            <Select options={[
              { value: "ethereum-sepolia", label: "ethereum-sepolia" },
              { value: "bsc-testnet", label: "bsc-testnet" }
            ]} />
          </Form.Item>
          <Form.Item name="wallet_address" label="wallet_address" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="market_address" label="market_address" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="selected_team" label="selected_team" rules={[{ required: true }]}>
            <Select options={[{ value: 1, label: "Home" }, { value: 2, label: "Away" }]} />
          </Form.Item>
          <Space align="center">
            <Button type="primary" htmlType="submit" loading={loading}>发起下单（自动闭环）</Button>
            <Button onClick={() => setDisableAuto((v) => !v)}>{disableAuto ? "启用自动闭环" : "禁用自动闭环"}</Button>
          </Space>
        </Form>
        {error && <Alert type="error" message={error} />}
        {result && <Alert type="success" message="成功" description={<pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(result, null, 2)}</pre>} />}
        <div>
          <Typography.Title level={5}>日志</Typography.Title>
          <pre style={{ maxHeight: 240, overflow: "auto", background: "#f5f5f5", padding: 12 }}>{logs.join("\n")}</pre>
        </div>
      </Space>
    </div>
  );
}