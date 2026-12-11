'use client';
import { App, ConfigProvider, theme } from 'antd';
import enGB from 'antd/locale/en_GB';
import type { ReactNode } from 'react';

// Warm neutral canvas, ink-black pill actions, lime and lilac accents
export default function Providers({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider
      locale={enGB}
      theme={{
        algorithm: theme.defaultAlgorithm,
        // A fixed key keeps server-rendered and browser CSS variables in step
        cssVar: { key: 'pgcrm' },
        hashed: false,
        token: {
          colorPrimary: '#141414',
          colorInfo: '#5b45c2',
          colorSuccess: '#3d8b2f',
          colorWarning: '#d98200',
          colorError: '#e5484d',
          colorLink: '#141414',
          colorLinkHover: '#5b45c2',
          colorText: '#141414',
          colorTextSecondary: '#6f6c66',
          colorTextTertiary: '#a19d95',
          colorBorder: '#e2ded5',
          colorBorderSecondary: '#ece9e2',
          colorBgLayout: '#ebe9e4',
          colorFillSecondary: '#f3f1ec',
          colorFillTertiary: '#f6f4f0',
          borderRadius: 12,
          borderRadiusLG: 20,
          borderRadiusSM: 8,
          controlHeight: 38,
          controlHeightLG: 46,
          fontFamily: 'var(--font-geist-sans), -apple-system, "Segoe UI", Roboto, sans-serif',
          fontSize: 14,
          boxShadowSecondary: '0 24px 60px -24px rgba(20,20,20,.35), 0 2px 6px rgba(20,20,20,.06)',
        },
        components: {
          Button: { borderRadius: 999, borderRadiusLG: 999, borderRadiusSM: 999, primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none', fontWeight: 500, paddingInline: 18 },
          Table: { headerBg: 'transparent', headerColor: '#6f6c66', headerSplitColor: 'transparent', rowHoverBg: '#f7f5f0', rowSelectedBg: '#efeafe', rowSelectedHoverBg: '#e6defd', borderColor: '#efece6', cellPaddingBlock: 12, headerBorderRadius: 0 },
          Segmented: { trackBg: '#efede7', itemSelectedBg: '#141414', itemSelectedColor: '#ffffff', borderRadius: 999, borderRadiusSM: 999, trackPadding: 3 },
          Tabs: { itemSelectedColor: '#141414', inkBarColor: '#141414', itemColor: '#6f6c66', itemHoverColor: '#141414', titleFontSize: 14 },
          Card: { borderRadiusLG: 24, headerFontSize: 15 },
          Modal: { borderRadiusLG: 28, titleFontSize: 18 },
          Input: { activeBorderColor: '#141414', hoverBorderColor: '#a19d95', activeShadow: '0 0 0 3px rgba(215,243,106,.55)' },
          Select: { activeBorderColor: '#141414', hoverBorderColor: '#a19d95', optionSelectedBg: '#eefabf', activeOutlineColor: 'rgba(215,243,106,.55)' },
          InputNumber: { activeBorderColor: '#141414', hoverBorderColor: '#a19d95', activeShadow: '0 0 0 3px rgba(215,243,106,.55)' },
          Tag: { borderRadiusSM: 999 },
          Drawer: { colorBgElevated: '#fbfaf7' },
          Dropdown: { borderRadiusLG: 16, controlItemBgHover: '#f3f1ec' },
          Tooltip: { colorBgSpotlight: '#141414', borderRadius: 10 },
          Checkbox: { colorPrimary: '#141414' },
          Radio: { buttonSolidCheckedBg: '#141414', buttonSolidCheckedHoverBg: '#2a2a2a' },
        },
      }}
    >
      <App>{children}</App>
    </ConfigProvider>
  );
}
