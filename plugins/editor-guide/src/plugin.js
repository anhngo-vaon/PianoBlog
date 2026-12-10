const section = (text) => ({ type: "section", text });
const accordion = (label, text) => ({ type: "accordion", label, blocks: [section(text)] });

// This guide is read-only and requires no access to content or personal data.
export default {
	routes: {
		admin: {
			permission: "content:read_drafts",
			handler: async () => ({
				blocks: [
					{ type: "header", text: "ホームページ更新ガイド" },
					section("このガイドでは、管理画面から文章や写真を更新する方法をご案内します。初めての方は、まず「基本の手順」からお読みください。"),
					{ type: "banner", variant: "default", title: "保存と公開は別の操作です", description: "保存した変更は、公開するまでホームページに反映されない場合があります。" },
					{ type: "divider" },
					{ type: "header", text: "基本の手順" },
					section("1. 左側のメニューから、変更したい項目（ブログ記事、レッスンなど）を選びます。"),
					section("2. 一覧から編集したい内容を開き、文章や写真を変更します。新しく作る場合は「Add New」を選びます。"),
					section("3. 「Save」または「Save changes」を押して保存します。プレビューが使える場合は、公開前に内容を確認します。"),
					section("4. 「Publish」または「Publish changes」を押し、確認画面に従います。公開後、ホームページを開いて表示を確認してください。"),
					{ type: "divider" },
					{ type: "header", text: "どこを編集すればいい？" },
					accordion("ブログ記事", "お知らせや教室の出来事を掲載します。タイトルと日付を入力し、本文を書きます。必要に応じて抜粋、アイキャッチ画像、カテゴリーも設定できます。"),
					accordion("レッスン", "コース名、対象、説明、料金、回数・時間、画像などを変更します。「表示順」は数字が小さいものから並びます。"),
					accordion("スケジュール", "教室のレッスンの曜日、内容、時間、写真を変更します。「表示順」は数字が小さいものから並びます。"),
					accordion("ギャラリー", "写真とキャプションを追加・変更できます。表示順や、写真を縦長にする設定もあります。"),
					accordion("よくあるご質問", "質問と回答を追加・変更できます。「表示順」は数字が小さいものから並びます。"),
					accordion("はじめての方へ", "代表挨拶の文章、署名や写真などを変更できます。既存の項目を開いて編集してください。"),
					accordion("教室紹介ページ・教室の特長", "教室紹介、講師の情報、教室の特長を変更できます。変更したい内容に合わせて項目を選びます。"),
					accordion("アクセスページ・LINE連絡先", "住所、アクセスの説明、LINE公式アカウントのURLを変更できます。LINEのURLは https で始まるものを入力してください。"),
					{ type: "divider" },
					{ type: "header", text: "写真を追加・変更する" },
					section("編集画面の「画像」や「アイキャッチ画像」を押し、登録済みの写真を選ぶか、新しい写真をアップロードします。代替テキストを入力できる場合は、写真の内容を短く説明します。保存・公開後、実際のページで写真の向きや見え方を確認してください。"),
					{ type: "divider" },
					{ type: "header", text: "公開カレンダーと公開予約" },
					section("左側の「Calendar」では、公開済みや公開予定の内容を日付ごとに確認できます。項目を選ぶと詳細が表示されます。"),
					section("公開日時を予約するには、編集画面で保存後に「Schedule」を選び、日時と画面に表示されるタイムゾーンを確認します。権限によっては予約や公開ができない場合があります。"),
					{ type: "banner", variant: "default", title: "レッスン時間を変更するには", description: "Calendar は記事などの公開予定を確認する場所です。教室の時間割は左側の「スケジュール」から編集してください。" },
					{ type: "divider" },
					{ type: "header", text: "困ったときは" },
					accordion("保存したのに変更が表示されません", "公開ボタンを押したか確認し、ホームページを再読み込みしてください。公開予約を設定した場合は、予約日時も確認してください。"),
					accordion("編集や公開のボタンが見つかりません", "アカウントの権限によって操作できる範囲が異なります。管理者に権限をご確認ください。"),
					accordion("元の内容に戻したいです", "編集画面に履歴（History / Revisions）が表示されている場合は、以前の内容を確認できます。復元前に内容を確認し、必要に応じて管理者に相談してください。"),
				],
			}),
		},
	},
};
