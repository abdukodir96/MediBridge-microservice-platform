import { MemberLang } from '../../libs/enums/member.enum';

export type MailKind =
	'passwordReset' | 'passwordChanged' | 'verifyEmail' | 'emailChanged';

interface MailText {
	subject: string;
	title: string;
	text: string;
	button?: string;
	note: string;
}

// Fixed texts only. Nothing a member typed (a nickname, for example) goes into
// a mail: anyone can sign up with someone else's address, and their text would
// arrive there in MediBridge's name.
const TEXTS: Record<MemberLang, Record<MailKind, MailText>> = {
	[MemberLang.EN]: {
		passwordReset: {
			subject: 'Reset your MediBridge password',
			title: 'Reset your password',
			text: 'We received a request to reset the password of your MediBridge account. Use the button below to choose a new one. The link works once and expires in 30 minutes.',
			button: 'Choose a new password',
			note: 'If you did not ask for this, you can ignore this email. Your password stays the same.',
		},
		passwordChanged: {
			subject: 'Your MediBridge password was changed',
			title: 'Your password was changed',
			text: 'The password of your MediBridge account has just been changed, and all devices were logged out. Please log in with your new password.',
			button: 'Log in',
			note: 'If this was not you, use “Forgot password?” on the login page right away and check who has access to your mailbox.',
		},
		verifyEmail: {
			subject: 'Confirm your email address for MediBridge',
			title: 'Confirm your email address',
			text: 'Please confirm that this email address belongs to you. Until then you can browse MediBridge, but not request a booking or list a clinic. The link expires in 24 hours.',
			button: 'Confirm email address',
			note: 'If you did not create a MediBridge account, please ignore this email and do not press the button.',
		},
		emailChanged: {
			subject: 'Your MediBridge email address was changed',
			title: 'Your email address was changed',
			text: 'Your MediBridge account now uses a different email address. We will not send account emails to this address any more.',
			note: 'If this was not you, please contact MediBridge support right away.',
		},
	},
	[MemberLang.KO]: {
		passwordReset: {
			subject: 'MediBridge 비밀번호 재설정',
			title: '비밀번호를 재설정하세요',
			text: 'MediBridge 계정의 비밀번호 재설정 요청을 받았습니다. 아래 버튼을 눌러 새 비밀번호를 설정해 주세요. 링크는 한 번만 사용할 수 있으며 30분 후 만료됩니다.',
			button: '새 비밀번호 설정',
			note: '직접 요청하지 않으셨다면 이 이메일을 무시하셔도 됩니다. 비밀번호는 변경되지 않습니다.',
		},
		passwordChanged: {
			subject: 'MediBridge 비밀번호가 변경되었습니다',
			title: '비밀번호가 변경되었습니다',
			text: 'MediBridge 계정의 비밀번호가 방금 변경되어 모든 기기에서 로그아웃되었습니다. 새 비밀번호로 로그인해 주세요.',
			button: '로그인',
			note: '직접 변경하지 않으셨다면 로그인 페이지의 “비밀번호를 잊으셨나요?”를 바로 이용하시고, 이메일 계정에 다른 사람이 접근할 수 있는지 확인해 주세요.',
		},
		verifyEmail: {
			subject: 'MediBridge 이메일 주소를 인증해 주세요',
			title: '이메일 주소를 인증해 주세요',
			text: '이 이메일 주소가 본인의 것인지 확인해 주세요. 인증 전에는 MediBridge를 둘러볼 수 있지만 예약 요청이나 클리닉 등록은 할 수 없습니다. 링크는 24시간 후 만료됩니다.',
			button: '이메일 주소 인증',
			note: 'MediBridge 계정을 만들지 않으셨다면 버튼을 누르지 마시고 이 이메일을 무시해 주세요.',
		},
		emailChanged: {
			subject: 'MediBridge 이메일 주소가 변경되었습니다',
			title: '이메일 주소가 변경되었습니다',
			text: 'MediBridge 계정의 이메일 주소가 다른 주소로 변경되었습니다. 앞으로 이 주소로는 계정 관련 이메일을 보내지 않습니다.',
			note: '직접 변경하지 않으셨다면 즉시 MediBridge 고객지원에 문의해 주세요.',
		},
	},
	[MemberLang.ZH]: {
		passwordReset: {
			subject: '重置您的 MediBridge 密码',
			title: '重置密码',
			text: '我们收到了重置您 MediBridge 账号密码的请求。请点击下方按钮设置新密码。该链接只能使用一次，30 分钟后失效。',
			button: '设置新密码',
			note: '如果这不是您本人的操作，请忽略此邮件，您的密码不会改变。',
		},
		passwordChanged: {
			subject: '您的 MediBridge 密码已更改',
			title: '您的密码已更改',
			text: '您的 MediBridge 账号密码刚刚已更改，所有设备均已退出登录。请使用新密码登录。',
			button: '登录',
			note: '如果这不是您本人的操作，请立即在登录页面使用“忘记密码？”，并检查是否有他人可以访问您的邮箱。',
		},
		verifyEmail: {
			subject: '请验证您的 MediBridge 邮箱地址',
			title: '请验证您的邮箱地址',
			text: '请确认此邮箱地址属于您本人。验证之前，您可以浏览 MediBridge，但无法提交预约请求或登记诊所。该链接将在 24 小时后失效。',
			button: '验证邮箱地址',
			note: '如果您没有注册 MediBridge 账号，请忽略此邮件，不要点击按钮。',
		},
		emailChanged: {
			subject: '您的 MediBridge 邮箱地址已更改',
			title: '您的邮箱地址已更改',
			text: '您的 MediBridge 账号现已改用其他邮箱地址。我们将不再向此地址发送账号相关邮件。',
			note: '如果这不是您本人的操作，请立即联系 MediBridge 客服。',
		},
	},
	[MemberLang.JA]: {
		passwordReset: {
			subject: 'MediBridgeのパスワード再設定',
			title: 'パスワードの再設定',
			text: 'MediBridgeアカウントのパスワード再設定のリクエストを受け付けました。下のボタンから新しいパスワードを設定してください。リンクは1回のみ有効で、30分後に期限が切れます。',
			button: '新しいパスワードを設定',
			note: 'お心当たりがない場合は、このメールを無視してください。パスワードは変更されません。',
		},
		passwordChanged: {
			subject: 'MediBridgeのパスワードが変更されました',
			title: 'パスワードが変更されました',
			text: 'MediBridgeアカウントのパスワードが変更され、すべての端末からログアウトされました。新しいパスワードでログインしてください。',
			button: 'ログイン',
			note: 'お心当たりがない場合は、すぐにログインページの「パスワードをお忘れですか？」から再設定し、メールアカウントに第三者がアクセスできないかご確認ください。',
		},
		verifyEmail: {
			subject: 'MediBridgeのメールアドレスをご確認ください',
			title: 'メールアドレスの確認',
			text: 'このメールアドレスがご本人のものであることをご確認ください。確認が完了するまで、MediBridgeの閲覧はできますが、予約リクエストやクリニックの登録はできません。リンクは24時間後に期限が切れます。',
			button: 'メールアドレスを確認',
			note: 'MediBridgeのアカウントを作成していない場合は、ボタンを押さずにこのメールを無視してください。',
		},
		emailChanged: {
			subject: 'MediBridgeのメールアドレスが変更されました',
			title: 'メールアドレスが変更されました',
			text: 'MediBridgeアカウントのメールアドレスが別のアドレスに変更されました。今後、このアドレスにはアカウントに関するメールは届きません。',
			note: 'お心当たりがない場合は、すぐにMediBridgeサポートまでご連絡ください。',
		},
	},
};

const FALLBACK_HINT: Record<MemberLang, string> = {
	[MemberLang.EN]: 'If the button does not work, open this address:',
	[MemberLang.KO]: '버튼이 작동하지 않으면 다음 주소를 열어 주세요:',
	[MemberLang.ZH]: '如果按钮无法使用，请打开以下地址：',
	[MemberLang.JA]: 'ボタンが機能しない場合は、次のアドレスを開いてください：',
};

// Colors of the web app (globals.css). Tables and inline styles, because mail
// programs ignore most other CSS.
export const renderMail = (
	kind: MailKind,
	lang: MemberLang,
	url?: string,
): { subject: string; text: string; html: string } => {
	const { subject, title, text, button, note } = TEXTS[lang][kind];
	const action =
		button && url
			? `<p style="margin:28px 0"><a href="${url}" style="display:inline-block;padding:14px 26px;border-radius:12px;background:#125453;color:#ffffff;font-weight:bold;text-decoration:none">${button}</a></p>
<p style="margin:0 0 20px;font-size:12px;line-height:20px;color:#5c6b6a">${FALLBACK_HINT[lang]}<br><a href="${url}" style="color:#125453;word-break:break-all">${url}</a></p>`
			: '';

	return {
		subject,
		text: [
			title,
			text,
			button && url ? `${button}: ${url}` : '',
			note,
			'MediBridge',
		]
			.filter(Boolean)
			.join('\n\n'),
		html: `<!doctype html>
<html lang="${lang.toLowerCase()}">
<body style="margin:0;background:#ece7dd;font-family:Arial,Helvetica,sans-serif;color:#14201f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece7dd"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e4ddd0;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#0d3b3b">MediBridge</p>
<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:24px;line-height:32px;color:#0d3b3b">${title}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:24px">${text}</p>
${action}
<p style="margin:0;padding-top:20px;border-top:1px solid #e4ddd0;font-size:13px;line-height:21px;color:#5c6b6a">${note}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`,
	};
};
