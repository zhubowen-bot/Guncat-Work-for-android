// DeepSeekGuidePage: 设置 →「模型」→「模型配置」右上角的「配置指引」入口。
//
// 目标是把「选内置方案 → 注册开放平台 → 创建 API Key → 粘贴回应用」讲清楚。
// 截图来自上游 guides/deepseek/（01 / 05 已裁成界面区域），随包放在 resources/guides/deepseek/，
// 渲染层按 RESOURCE_BASE 静态加载（桌面 app://guncat/res/，Android ./resources/）。
//
// 外链打开方式（不改宿主）：用原生 <a target="_blank" rel="noopener noreferrer">。
//   · 桌面端：main/window.ts 的 setWindowOpenHandler 把 http(s) 外链交给系统浏览器；
//   · Android WebView：未开启多窗口，外链导航会被 shouldOverrideUrlLoading 拦截并交给
//     ACTION_VIEW 打开系统浏览器（见 MainActivity），因此不需要新增原生桥；
//   · 页面同时提供「复制平台链接」按钮与可见 URL，作为无法拉起浏览器时的手动兜底。
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { RESOURCE_BASE } from './AgentGlyph'
import { copyText } from '../clipboard'
import {
  IconBook,
  IconCopy,
  IconFlag,
  IconInfo,
  IconLink,
  IconLock,
  IconRefresh
} from '../icons'

/** DeepSeek 开放平台 API keys 页面（比首页少一步跳转） */
export const DEEPSEEK_PLATFORM_URL: string = 'https://platform.deepseek.com/api_keys'
export const DEEPSEEK_PLATFORM_HOST: string = 'platform.deepseek.com'

export interface DeepSeekGuideStep {
  no: string
  title: string
  body: string
  image: string
  caption: string
  /** 截图宽高比（宽 / 高），用于在图片加载前占位，避免布局跳动 */
  ratio: number
}

/** 五步配置说明（文案按 Android 的实际入口与存储口径改写） */
export const DEEPSEEK_GUIDE_STEPS: DeepSeekGuideStep[] = [
  {
    no: '01',
    title: '选择 DeepSeek 方案',
    body:
      '打开「设置」的「模型」分组，进入「模型配置」，在「配置方案」里点选内置的 Deepseek。' +
      '接入协议、Base URL 和模型都已经填好，不需要修改。',
    image: 'guides/deepseek/01-select-profile.png',
    caption: '在配置方案列表中点选 Deepseek',
    ratio: 1240 / 970
  },
  {
    no: '02',
    title: '注册或登录开放平台',
    body:
      '在浏览器打开 platform.deepseek.com，输入手机号，点「发送验证码」，填入收到的验证码后登录。' +
      '未注册的手机号会自动完成注册。',
    image: 'guides/deepseek/02-sign-in.png',
    caption: '开放平台登录页：手机号 + 验证码，未注册会自动注册',
    ratio: 1200 / 800
  },
  {
    no: '03',
    title: '进入 API keys 页面',
    body:
      '登录后请确保账户有余额，推荐先充值 1-2 元进行尝试。然后进入「API keys」页面' +
      '（桌面端在左侧菜单，手机上可能在菜单按钮里）。页面会列出已有的密钥，右上角就是创建入口。',
    image: 'guides/deepseek/03-api-keys.png',
    caption: 'API keys 页面：右上角「创建 API key」',
    ratio: 750 / 390
  },
  {
    no: '04',
    title: '创建并复制 Key',
    body:
      '输入一个容易辨认的名称，点「创建」。生成后立即复制以 sk- 开头的完整密钥；' +
      '弹窗关闭后就无法再次查看。',
    image: 'guides/deepseek/04-create-key.png',
    caption: '填写名称后创建，生成时复制完整密钥',
    ratio: 600 / 360
  },
  {
    no: '05',
    title: '粘贴回应用',
    body:
      '回到「设置」的「模型」分组，进入「模型配置」，把密钥粘贴到「API Key」输入框。' +
      '修改会自动保存；返回聊天页，在模型选择器里选中 Deepseek 即可开始对话。',
    image: 'guides/deepseek/05-paste-key.png',
    caption: '把 Key 粘贴到「API Key」输入框',
    ratio: 1240 / 990
  }
]

interface GuideNote {
  key: string
  title: string
  body: string
  icon: ReactNode
}

const GUIDE_NOTES: GuideNote[] = [
  {
    key: 'once',
    title: '密钥只显示一次',
    body: '创建后立即复制并保存。如果忘了，只能重新创建一个新的 Key。',
    icon: <IconLock size={18} />
  },
  {
    key: 'local',
    title: '只保存在本机',
    body:
      'API Key 只写入本机应用配置，不会上传到服务器。Android 端没有系统凭据保险库，' +
      '密钥以明文保存在应用私有目录（仅本机可读）；桌面端用系统凭据保险库加密保存（与登录账户绑定）。' +
      '换到新机器需要重新填写，不要把 Key 发给他人，也不要粘贴到不信任的网站。',
    icon: <IconInfo size={18} />
  },
  {
    key: 'replace',
    title: '需要更换密钥时',
    body:
      '在「配置方案」里选中 Deepseek，把新的 Key 粘贴到「API Key」输入框即可覆盖旧值；修改会自动保存。',
    icon: <IconRefresh size={18} />
  },
  {
    key: 'account',
    title: '调用前确认账户可用',
    body: '开放平台可能需要完成实名认证或充值后才能调用，具体以平台页面为准。',
    icon: <IconFlag size={18} />
  }
]

export function DeepSeekGuidePage() {
  const [copyHint, setCopyHint] = useState('')
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  async function copyLink(): Promise<void> {
    const ok = await copyText(DEEPSEEK_PLATFORM_URL)
    setCopyHint(ok ? '已复制链接' : '复制失败，请长按链接手动复制')
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null
      setCopyHint('')
    }, 2400)
  }

  return (
    <div className="settings-extra-page guide-page">
      <section className="guide-hero">
        <div className="guide-hero__head">
          <span className="guide-hero__icon" aria-hidden="true">
            <IconBook size={26} />
          </span>
          <div className="settings-extra-hero__text">
            <h3>用 DeepSeek 开始对话</h3>
            <p>选好内置方案，注册开放平台并创建 API Key，再粘贴回应用即可。</p>
          </div>
        </div>
        <p className="guide-hero__hint">
          已有 API Key？直接选择 Deepseek 方案，把 Key 粘贴到「API Key」即可。
        </p>
        <div className="guide-actions">
          <a
            className="btn btn--primary guide-cta"
            href={DEEPSEEK_PLATFORM_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <IconLink size={16} />
            打开 DeepSeek 开放平台
          </a>
          <button
            type="button"
            className="btn guide-copy"
            onClick={() => void copyLink()}
          >
            <IconCopy size={15} />
            {copyHint !== '' ? copyHint : '复制平台链接'}
          </button>
          <code className="guide-url" title="可长按或选中复制">
            {DEEPSEEK_PLATFORM_URL}
          </code>
        </div>
      </section>

      <div className="guide-label">配置步骤</div>
      <div className="guide-steps">
        {DEEPSEEK_GUIDE_STEPS.map((step) => (
          <section className="guide-step" key={step.no}>
            <header className="guide-step__head">
              <span className="guide-step__no" aria-hidden="true">
                {step.no}
              </span>
              <h3>{step.title}</h3>
            </header>
            <p className="guide-step__body">{step.body}</p>
            <figure className="guide-step__figure">
              <img
                src={RESOURCE_BASE + step.image}
                alt={step.caption}
                loading="lazy"
                style={{ aspectRatio: step.ratio }}
              />
              <figcaption>{step.caption}</figcaption>
            </figure>
          </section>
        ))}
      </div>

      <div className="guide-label">小提示</div>
      <div className="guide-notes">
        {GUIDE_NOTES.map((note) => (
          <div className="guide-note" key={note.key}>
            <span className="guide-note__icon" aria-hidden="true">
              {note.icon}
            </span>
            <span className="guide-note__text">
              <strong>{note.title}</strong>
              <small>{note.body}</small>
            </span>
          </div>
        ))}
      </div>

      <p className="guide-footnote">
        开放平台页面与账号规则由 DeepSeek 提供，截图可能随官网改版变化；打开平台失败时可复制上方链接到浏览器访问。
      </p>
    </div>
  )
}
