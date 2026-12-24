# 🌐 AI Translator - Chrome Extension

<p align="center">
  <img src="translator-extension/icon.png" alt="AI Translator Logo" width="128" height="128">
</p>

<p align="center">
  <strong>Dịch Thông Minh Bằng AI</strong><br>
  Dịch nhanh văn bản với AI. Hover để dịch tức thì, bôi đen để dịch nhanh, dịch cả trang song ngữ, khung dịch văn bản trong Side Panel. Giao diện 21 ngôn ngữ, sáng/tối.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.5.1-blue.svg" alt="Version">
  <img src="https://img.shields.io/badge/manifest-v3-green.svg" alt="Manifest V3">
  <img src="https://img.shields.io/badge/license-MIT-orange.svg" alt="License">
</p>

---

## 📋 Mục Lục

- [✨ Tính Năng](#-tính-năng)
- [🖼️ Ảnh Chụp Màn Hình](#️-ảnh-chụp-màn-hình)
- [🛠️ Cài Đặt](#️-cài-đặt)
- [📖 Hướng Dẫn Sử Dụng](#-hướng-dẫn-sử-dụng)
- [⚙️ Cấu Hình](#️-cấu-hình)
- [🏗️ Cấu Trúc Dự Án](#️-cấu-trúc-dự-án)
- [🔧 Công Nghệ Sử Dụng](#-công-nghệ-sử-dụng)
- [🤝 Đóng Góp](#-đóng-góp)
- [📄 Giấy Phép](#-giấy-phép)

---

## ✨ Tính Năng

### 🎯 Tính Năng Chính

| Tính Năng | Mô Tả |
|-----------|-------|
| **🖱️ Dịch Khi Hover** | Di chuột qua văn bản để xem bản dịch tức thì trong tooltip |
| **📝 Dịch Khi Bôi Đen** | Chọn văn bản và nhấp vào biểu tượng dịch để xem bản dịch đầy đủ |
| **🧾 Khung Dịch Văn Bản** | Mở Side Panel từ popup, gõ hoặc dán văn bản (tối đa 5000 ký tự), tự phát hiện ngôn ngữ nguồn, Ctrl+Enter để dịch, sao chép, đảo chiều |
| **📄 Dịch Cả Trang** | Nút "Dịch" trong popup: song ngữ (bản dịch trong hộp nền hồng nhạt dưới từng đoạn, chữ ngắn hiện cùng dòng) hoặc thay thế tại chỗ; mỗi đoạn đang dịch có vòng xoay nhỏ. Bỏ qua menu, header, footer như Immersive Translate (bật công tắc "Dịch toàn trang" nếu muốn dịch hết). Ưu tiên vùng đang xem và nội dung chính, dịch cả iframe, nội dung tải thêm và thuộc tính (alt, title, placeholder). AI bám thuật ngữ nhờ "hồ sơ trang" lập một lần cho mỗi trang. Nút "Hiện bản gốc" khôi phục tức thì |
| **🌍 Hỗ Trợ 50+ Ngôn Ngữ** | Dịch sang/từ hơn 50 ngôn ngữ phổ biến trên thế giới |
| **⚙️ Trang Cài Đặt** | Popup chỉ giữ hành động trên trang hiện tại; giao diện sáng/tối, ngôn ngữ UI, ngôn ngữ đích mặc định, tra cứu khi di chuột và danh sách trang đã tắt nằm ở trang Cài đặt (bánh răng trong popup). Mọi thay đổi tự lưu |
| **🎨 Chế Độ Tối/Sáng** | Hỗ trợ Dark Mode và Light Mode theo sở thích |
| **🌐 Giao diện 21 ngôn ngữ** | Mặc định tiếng Anh; đổi trong Cài đặt: Tiếng Việt, 简体中文, 繁體中文 (台灣/香港), 日本語, 한국어, Español, Français, Deutsch, Italiano, Português (Brasil/Portugal), Русский, Türkçe, Bahasa Indonesia, ไทย, हिन्दी, العربية, فارسی, עברית (ba ngôn ngữ cuối hiển thị phải sang trái) |
| **🔒 Chặn Trang Web** | Tắt tính năng hover translate trên các trang web cụ thể |
| **📋 Menu Context** | Nhấp chuột phải để dịch văn bản đã chọn |

### 🌐 Ngôn Ngữ Hỗ Trợ

Extension hỗ trợ dịch sang/từ hơn **50 ngôn ngữ** bao gồm:

<details>
<summary>📌 Xem danh sách đầy đủ</summary>

| Nhóm | Ngôn Ngữ |
|------|----------|
| **Châu Á** | Tiếng Việt, Tiếng Anh, Tiếng Trung (Giản thể & Phồn thể), Tiếng Nhật, Tiếng Hàn, Tiếng Thái, Tiếng Lào, Tiếng Khmer, Tiếng Myanmar, Tiếng Hindi, Tiếng Bengali, Tiếng Tamil, Tiếng Telugu, Tiếng Malayalam, Tiếng Punjabi, Tiếng Urdu |
| **Châu Âu** | Tiếng Đức, Tiếng Pháp, Tiếng Tây Ban Nha, Tiếng Bồ Đào Nha, Tiếng Ý, Tiếng Hà Lan, Tiếng Nga, Tiếng Ba Lan, Tiếng Séc, Tiếng Hungary, Tiếng Romania, Tiếng Bulgaria, Tiếng Hy Lạp, Tiếng Thổ Nhĩ Kỳ, Tiếng Ukraine, Tiếng Serbia, Tiếng Croatia, Tiếng Slovak, Tiếng Slovenia, Tiếng Lithuania, Tiếng Latvia, Tiếng Estonia, Tiếng Phần Lan, Tiếng Thụy Điển, Tiếng Na Uy, Tiếng Đan Mạch |
| **Trung Đông** | Tiếng Ả Rập, Tiếng Hebrew, Tiếng Ba Tư, Tiếng Kurdish |
| **Đông Nam Á** | Tiếng Indonesia, Tiếng Malaysia, Tiếng Filipino |
| **Khác** | Tiếng Swahili, Tiếng Afrikaans, Tiếng Malta, Tiếng Sinhala, Tiếng Hmong |

</details>

---

## 🖼️ Ảnh Chụp Màn Hình

### Giao Diện Popup (Light Mode)
```
┌─────────────────────────────────────┐
│  🌐  AI Translator      [khung] [⚙] │
├─────────────────────────────────────┤
│  Dịch trang này                     │
│  TỪ                 SANG            │
│  [🇬🇧 Tiếng Anh ▼] → [🇻🇳 Tiếng Việt ▼] │
│  [ Song ngữ ] [ Thay thế ]          │
│  ─────────────────────────────────  │
│  Dịch toàn trang            (   ●)  │
│  [       ✨ Dịch        ]           │
├─────────────────────────────────────┤
│  Tắt tra cứu khi di chuột   (   ●)  │
├─────────────────────────────────────┤
│  🖱 Bôi đen văn bản trên trang rồi   │
│     bấm biểu tượng để dịch nhanh.   │
└─────────────────────────────────────┘
```
Mọi thay đổi tự lưu, không có nút Lưu. Chủ đề và ngôn ngữ giao diện nằm ở
trang Cài đặt (bánh răng góc phải).

### Tính Năng Dịch Khi Hover
Khi di chuột qua văn bản tiếng nước ngoài, tooltip hiển thị bản dịch:
```
              ┌────────────────────┐
              │   Xin chào!        │
              │        ▼           │
              └────────────────────┘
        "Hello World" ← (văn bản gốc)
```

### Tính Năng Dịch Khi Bôi Đen
1. Bôi đen văn bản cần dịch
2. Nhấp vào biểu tượng 🌐 xuất hiện
3. Xem kết quả trong popup đẹp mắt

---

## 🛠️ Cài Đặt

### Cài Đặt Từ Source Code

1. **Clone repository**
   ```bash
   git clone https://github.com/vuhai2002/AITranslatorExtension.git
   ```

2. **Mở Chrome Extensions**
   - Truy cập `chrome://extensions/`
   - Bật **Developer mode** (góc trên bên phải)

3. **Load extension**
   - Nhấp vào **Load unpacked**
   - Chọn thư mục `translator-extension`

4. **Sử dụng**
   - Biểu tượng extension sẽ xuất hiện trên toolbar của Chrome
   - Nhấp vào để mở popup cài đặt

---

## 📖 Hướng Dẫn Sử Dụng

### 1️⃣ Dịch Khi Di Chuột (Hover Translate)

> **Lưu ý:** Tính năng này phải được bật trong cài đặt

1. Di chuyển con trỏ chuột đến văn bản cần dịch
2. Đợi khoảng 200ms
3. Tooltip với bản dịch sẽ xuất hiện phía trên con trỏ

**Các element hỗ trợ:**
- Headings (h1-h7)
- Links, Labels, Buttons
- Paragraphs, Spans
- Table cells, Sections
- YouTube formatted strings

### 2️⃣ Dịch Khi Bôi Đen (Select Translate)

1. **Bôi đen** văn bản cần dịch
2. Biểu tượng 🌐 nhỏ sẽ xuất hiện ngay dưới vùng chọn
3. **Nhấp** vào biểu tượng
4. Spinner loading hiển thị trong khi chờ
5. Popup kết quả xuất hiện với:
   - Header màu xanh với logo
   - Nút đóng (×)
   - Nội dung dịch có thể scroll

### 3️⃣ Dịch Từ Context Menu

1. **Bôi đen** văn bản cần dịch
2. **Nhấp chuột phải**
3. Chọn **"Dịch với AI Translator"**

---

## ⚙️ Cấu Hình

### Cài Đặt Trong Popup

Popup (bấm icon) chỉ chứa hành động trên trang hiện tại. Mọi thay đổi tự lưu, không có nút Lưu.

| Trong popup | Mô Tả | Mặc Định |
|----------|-------|----------|
| **Từ -> Sang** | "Từ" mặc định "Tự nhận (ngôn ngữ phát hiện)", chọn lại được khi nhận sai (chỉ cho lần dịch này); "Sang" là ngôn ngữ đích dùng chung cho bôi đen, di chuột, khung dịch và dịch trang; cả hai là dropdown có ô tìm kiếm | Tự nhận / Tiếng Việt |
| **Song ngữ / Thay thế** | Bản dịch dưới từng đoạn trong hộp nền hồng nhạt; chữ ngắn hiện inline cùng dòng, nhãn làm thanh cố định tràn thì thay tại chỗ, không đủ chỗ thì giữ nguyên và hiện bản dịch ở tooltip; hoặc thay hẳn văn bản gốc; đoạn đang gửi dịch có vòng xoay nhỏ ngay sau chữ | Song ngữ |
| **Dịch toàn trang** | Mặc định tắt: menu, header, footer giữ nguyên như Immersive Translate (tra cứu khi di chuột vẫn dùng được); bật để dịch cả menu, header và footer | Tắt |
| **Dịch / Hiện bản gốc** | Nút chính; ngôn ngữ phát hiện được hiện ngay trong ô "Từ" (mục "Tự nhận"); nút mờ khi trang đã là ngôn ngữ đích | |
| **Tắt tra cứu khi di chuột trên trang này** | Công tắc theo hostname | Tắt |

Trang Cài đặt (bánh răng trong popup, hoặc chuột phải icon > Tùy chọn):

| Tùy Chọn | Mô Tả | Mặc Định |
|----------|-------|----------|
| **Chủ đề** | Sáng hoặc Tối | Sáng |
| **Ngôn ngữ giao diện** | 21 ngôn ngữ, dropdown có tìm kiếm | English |
| **Ngôn ngữ đích mặc định** | Cùng giá trị với "Dịch sang" trong popup | Tiếng Việt |
| **Tra cứu khi di chuột** | Bật/tắt hover translate; danh sách trang đã tắt có nút gỡ | Tắt |

### API Dịch Thuật

Extension sử dụng 2 nguồn dịch:

| Service | Endpoint | Mô Tả |
|---------|----------|-------|
| **Google Translate** | `translate.googleapis.com` | Dùng cho hover translate (miễn phí, nhanh, gọi thẳng từ content script) |
| **AI Translator** | `translate-api.vuhai.io.vn/api/translate` | Bôi đen, menu chuột phải, khung dịch văn bản |
| **AI Translator** | `.../api/page-profile`, `.../api/translate/batch` | Dịch cả trang: hồ sơ trang (glossary) rồi dịch theo batch có kiểm tra |

---

## 🏗️ Cấu Trúc Dự Án

```
AITranslatorExtension/
├── 📄 README.md                    # File này
├── 📄 .gitignore                   # Git ignore rules
├── 📄 package.json                 # Script test/check, devDependency jsdom (pnpm)
├── 📁 scripts/                     # syntax-check, generate-locale-catalogs, review-locale-catalogs
├── 📁 tests/                       # 25 file test node:test (+ helpers/load-content-script-in-jsdom.js)
├── 📁 store-assets/                # Ô quảng cáo Chrome Web Store: HTML nguồn + PNG 440x280, 1400x560 (không đóng gói)
│
└── 📁 translator-extension/        # Source code của extension
    ├── 📄 manifest.json            # Chrome extension manifest (v3)
    ├── 📄 background.js            # Service worker entry (ES module)
    ├── 📁 background/              # Module của service worker
    │   ├── api-config.js           # URL server + override cho dev
    │   ├── install-token-store.js  # Xin/lưu install token
    │   ├── translation-api-client.js # Gọi API kèm X-Install-Token, tự xin lại token khi 401
    │   ├── translation-api-error.js
    │   ├── content-script-injector.js  # Chèn content script vào tab mở trước khi cài/cập nhật
    │   ├── localized-error-message.js  # Nạp catalog trong service worker để dịch câu lỗi
    │   ├── context-menu.js         # Menu chuột phải
    │   ├── message-router.js       # Dịch văn bản (side panel, bôi đen, menu chuột phải) qua port, dịch câu lỗi
    │   ├── abortable-request-port.js         # Request theo port của trang, trang đi hoặc thôi chờ thì abort
    │   ├── page-translation-tab-state.js     # Tiến độ theo tab + badge, hỏi lại trang khi tải xong
    │   └── page-translation-orchestrator.js  # Nối popup, content script và server cho dịch trang
    ├── 📁 content/                 # Content scripts, nạp theo thứ tự trong manifest
    │   ├── translation-namespace-and-ui-guards.js  # Namespace chung globalThis.AITranslator
    │   ├── in-page-notice-toast.js  # Hộp thông báo lỗi góc dưới trang
    │   ├── spinner-styles.js
    │   ├── settings-sync.js
    │   ├── hover-tooltip-view.js
    │   ├── hover-translate.js
    │   ├── select-translate-icon.js
    │   ├── translation-result-popup.js
    │   ├── selection-translation-request.js  # Bôi đen / menu chuột phải: port riêng, bỏ chờ sau 150 giây
    │   └── page-translation/       # Dịch cả trang (chạy trong mọi frame)
    │       ├── page-translation-node-rules.js   # Tag bỏ qua / inline / atomic
    │       ├── inline-placeholder-codec.js      # <i1>...</i1> cho markup inline
    │       ├── dom-segmenter.js                 # Cắt trang thành đoạn, tách câu khi quá dài
    │       ├── page-chrome-detector.js          # Bỏ qua header / nav / footer như Immersive Translate
    │       ├── bilingual-placement-rules.js     # Chữ ngắn inline cùng dòng, chữ dài khối dưới
    │       ├── translation-layout-guard.js      # Bản dịch làm hộp cao cố định tràn thì thay tại chỗ
    │       ├── translation-block-builder.js     # Dựng nội dung và khối song ngữ
    │       ├── page-context-collector.js        # title/meta/heading/trích đoạn cho hồ sơ trang
    │       ├── translation-batch-planner.js, translation-cache.js
    │       ├── viewport-priority-scheduler.js   # Chỉ gửi phần nhìn thấy (+2 màn dưới), dừng hẳn khi lỗi lặp lại
    │       ├── translation-renderer.js          # Song ngữ / thay thế / khôi phục
    │       ├── dynamic-content-observer.js      # MutationObserver cho SPA, bỏ qua thay đổi không đổi nội dung
    │       ├── dynamic-change-throttle.js       # Cửa sổ ổn định + trần số lần dịch lại, chặn đồng hồ và bộ đếm
    │       ├── paragraph-language-filter.js     # Bỏ đoạn đã đúng ngôn ngữ đích (trang dạng ứng dụng)
    │       ├── attribute-translator.js          # alt, title, placeholder, aria-label, value
    │       ├── page-translation-styles.js
    │       ├── background-request-channel.js    # Port tới background, đóng là request trên server bị hủy
    │       ├── page-navigation-watcher.js       # App đổi màn hình (hash, pushState) thì dừng dịch
    │       └── page-translation-controller.js   # Điều phối per frame, message với background
    ├── 📁 flags/                   # 52 cờ SVG 4x3 từ flag-icons (MIT, LICENSE.txt kèm theo), Serbia và Tây Ban Nha dùng bản dân sự cho nhẹ
    ├── 📁 sidepanel/               # Khung dịch văn bản (Side Panel, Chrome 116+)
    │   ├── side-panel.html / .css / .js
    │   ├── side-panel-language-bar.js        # Hàng Từ / đảo chiều / Sang (tự nhận ngôn ngữ, chọn lại được)
    │   ├── side-panel-result-card.js         # Thẻ kết quả: tên ngôn ngữ đích, huy hiệu AI, sao chép
    │   ├── side-panel-language-detection.js  # chrome.i18n.detectLanguage, offline
    │   └── side-panel-draft-store.js         # Lưu draft vào chrome.storage.session
    ├── 📁 shared/                  # Dùng chung cho popup + side panel (ES module)
    │   ├── supported-languages.js  # Danh sách 55 ngôn ngữ (nguồn duy nhất)
    │   ├── source-language-options.js  # Mục "Tự nhận (ngôn ngữ phát hiện)" + danh sách nguồn (popup, side panel)
    │   ├── language-dropdown.js / .css     # Dropdown ngôn ngữ có ô tìm kiếm (popup, options, side panel), tuỳ chọn hiện cờ
    │   ├── language-flags.js       # Ánh xạ ngôn ngữ -> cờ trong flags/ (flag-icons, MIT) cho popup, side panel, Cài đặt
    │   ├── translation-error-messages.js     # Thông báo lỗi VI/EN theo mã lỗi server
    │   ├── text-translation-request.js       # Side panel dịch văn bản qua port riêng, đóng panel là hủy trên server
    │   ├── ui-theme-and-language.js
    │   ├── settings-store.js       # Đọc/ghi/validate cài đặt trong chrome.storage.sync
    │   ├── language-dropdown-panel-placement.js  # Định vị bảng chọn trong viewport
    │   ├── form-feedback.css       # Chip, hint, dòng trạng thái/lỗi, toast
    │   ├── form-toggles.css        # Segmented control, công tắc
    │   ├── i18n.js                 # Nạp locales/<code>.json, t(key, params), điền data-i18n
    │   ├── ui-languages.js         # 21 ngôn ngữ giao diện, chuẩn hoá mã, RTL
    │   ├── theme-variables.css     # Bảng màu sáng/tối
    │   └── form-controls.css       # Segmented control, switch, select, nút, thẻ (popup + options)
    ├── 📄 popup.html               # Popup: hành động trên trang hiện tại
    ├── 📄 popup.js                 # Logic popup (ES module) + popup-page-translation-controls.js
    ├── 📄 styles.css               # Bố cục popup
    ├── 📄 options.html / .css / .js  # Trang Cài đặt (options_ui, mở trong tab)
    ├── 📁 locales/                 # Từ điển giao diện: en.json (gốc), vi.json (viết tay), 19 file sinh bằng model
    ├── 📁 _locales/                # Tên/mô tả trên Store cho 20 locale Chrome hỗ trợ (zh-HK không có thư mục riêng)
    └── 🖼️ icon.png                 # Logo của extension (16x16, 48x48, 128x128)
```

### Kiểm thử

Thư mục gốc repo có `package.json` chỉ để chạy tool (devDependency duy nhất là `jsdom` cho test):

```bash
node --test "tests/**/*.test.js"      # unit test các module thuần (node:test)
node scripts/syntax-check-extension-sources.mjs   # parse toàn bộ JS + manifest
node scripts/generate-locale-catalogs.mjs --api http://localhost:3000   # sinh locales/*.json và _locales/*/messages.json còn thiếu (--store-only: chỉ phần Store)
node scripts/review-locale-catalogs.mjs --only ja,ko [--dry-run]         # model rà lại bản dịch, tự sửa chỗ sai/thiếu tự nhiên, in danh sách sửa
```

### Đa ngôn ngữ giao diện

- Chuỗi giao diện nằm trong `translator-extension/locales/<code>.json` (khoá phẳng `nhóm.tên`, ví dụ `popup.translate`). `en.json` là nguồn gốc, `vi.json` viết tay; 19 ngôn ngữ còn lại sinh bằng chính server dịch của dự án qua `scripts/generate-locale-catalogs.mjs` (chỉ dịch khoá còn thiếu, giữ nguyên `{placeholder}`, thêm `--force` để dịch lại).
- HTML dùng `data-i18n="khoá"` (thêm `data-i18n-attr="title"` cho thuộc tính); JS dùng `t('khoá', { tham_số })` từ `shared/i18n.js`. Thiếu khoá thì rơi về tiếng Anh.
- Tên ngôn ngữ trong dropdown đích hiển thị theo ngôn ngữ giao diện nhờ `Intl.DisplayNames` có sẵn trong Chrome.
- `_locales/<mã>/messages.json` (tên và mô tả trên Store) cũng được script sinh cho cùng bộ ngôn ngữ.
- Test `tests/locale-catalogs.test.js` bắt buộc mọi file có đủ khoá và đúng placeholder như `en.json`.
- Quy trình sinh bản dịch mới: generate -> `review-locale-catalogs.mjs` (model rà lại, một lần gọi cho cả file để thống nhất xưng hô và thuật ngữ; bản sửa ngắn bất thường hoặc sai placeholder bị bỏ) -> đọc lại danh sách sửa -> test.

### Chi Tiết Các File

| File | Chức Năng |
|------|-----------|
| **manifest.json** | Cấu hình extension: permissions, scripts, icons, version |
| **background.js** + `background/` | Service worker: context menu, gọi API dịch có install token, gửi kết quả về content script, tự chèn content script vào tab mở trước khi cập nhật (`content-script-injector.js`) |
| `content/` | Chạy trên mọi trang web: hover translate, select translate, hiển thị popup kết quả. Các file dùng chung namespace `globalThis.AITranslator` |
| **popup.html** | Popup: thẻ "Trang này" (ngôn ngữ đích, song ngữ / thay thế, nút dịch), công tắc tra cứu theo trang, icon mở khung dịch và Cài đặt |
| **popup.js** | Logic popup: đọc cài đặt qua `shared/settings-store.js`, tự lưu khi đổi |
| **options.html/js** | Trang Cài đặt: chủ đề, ngôn ngữ UI, ngôn ngữ đích mặc định, tra cứu khi di chuột, trang đã tắt |
| **styles.css** | Bố cục popup; palette và controls dùng chung nằm trong `shared/` |

### Xác thực với server

Lần đầu chạy, extension gọi `POST /api/install-token` để nhận một token do
server ký, lưu trong `chrome.storage.local` và gửi kèm header
`X-Install-Token` ở mọi request dịch. Server dùng token này để giới hạn tần
suất theo từng cài đặt thay vì theo IP. Khi server trả `INSTALL_TOKEN_INVALID`
(ví dụ sau khi xoay secret), extension tự xin token mới một lần.

### Phát triển local

Để trỏ extension về server chạy trên máy (`http://localhost:3000`), mở
DevTools của service worker (chrome://extensions -> Service worker) và chạy:

```js
chrome.storage.local.set({ apiBaseUrlOverride: 'http://localhost:3000' })
```

Xóa override: `chrome.storage.local.remove('apiBaseUrlOverride')`. Server local
phải liệt kê id của extension trong `ALLOWED_ORIGINS`.

---

## 🔧 Công Nghệ Sử Dụng

### Core Technologies

| Công Nghệ | Phiên Bản | Mục Đích |
|-----------|-----------|----------|
| **Chrome Extension Manifest** | v3 | Cấu trúc extension hiện đại |
| **JavaScript ES6+** | - | Logic và DOM manipulation |
| **CSS3** | - | Styling với CSS Variables, Animations |
| **HTML5** | - | Cấu trúc popup |

### Chrome APIs Sử Dụng

```javascript
// Storage - cài đặt đồng bộ, install token, draft side panel
chrome.storage.sync.get() / set() / onChanged
chrome.storage.local.get() / set()      // install token, apiBaseUrlOverride khi dev
chrome.storage.session.get() / set()    // draft của khung dịch văn bản

// Context Menus - Menu chuột phải
chrome.contextMenus.create() / onClicked

// Scripting - chèn content script vào tab mở trước khi cài
chrome.scripting.executeScript()

// Messaging - Giao tiếp giữa các script
chrome.runtime.sendMessage() / onMessage / onInstalled
chrome.runtime.getURL()          // nạp cờ SVG trong flags/
chrome.runtime.getManifest()     // số phiên bản ở trang Cài đặt
chrome.runtime.openOptionsPage()
chrome.tabs.sendMessage()

// Tabs + badge - trạng thái dịch trang theo tab
chrome.tabs.query() / reload() / onUpdated / onRemoved
chrome.action.setBadgeText() / setBadgeBackgroundColor()

// Side panel và phát hiện ngôn ngữ offline
chrome.sidePanel.open()
chrome.i18n.detectLanguage()     // phát hiện ngôn ngữ, không gọi mạng
chrome.i18n.getMessage()         // tên/mô tả trên Store
```

### External APIs

| API | URL | Mục Đích |
|-----|-----|----------|
| Google Translate (Unofficial) | `translate.googleapis.com/translate_a/single` | Hover translate, và fallback khi AI lỗi |
| AI Translator | `translate-api.vuhai.io.vn/api/translate` | Bôi đen, menu chuột phải, khung dịch văn bản |
| AI Translator | `.../api/page-profile`, `.../api/translate/batch` | Dịch cả trang: hồ sơ trang rồi dịch theo batch |
| AI Translator | `.../api/install-token` | Xin install token cho mỗi bản cài |

---

## 🎨 Thiết Kế UI/UX

### Color Palette

Nguồn duy nhất: `translator-extension/shared/theme-variables.css` (trang đặt
`data-theme="dark"` trên `<body>` để đổi). Các token chính:

#### Light Theme
```css
--bg-color: #ffffff;        /* nền thẻ */
--page-bg: #f3f5fb;         /* nền sau các thẻ ở popup và Cài đặt */
--tip-bg: #eef1fb;          /* ô mẹo, nút đảo chiều ở side panel */
--text-color: #1e293b;
--text-muted: #64748b;
--primary-color: #4f46e5;
--secondary-color: #f8fafc;
--border-color: #e2e8f0;
--input-border: #cbd5e1;
--header-gradient: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
--accent-glow: rgba(79, 70, 229, 0.25);
```

#### Dark Theme
```css
--bg-color: #0f172a;
--page-bg: #0b1220;
--tip-bg: #1a2240;
--text-color: #e2e8f0;
--text-muted: #94a3b8;
--primary-color: #818cf8;
--secondary-color: #1e293b;
--border-color: #334155;
--header-gradient: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
--accent-glow: rgba(129, 140, 248, 0.35);
```

Ngoài ra còn `--primary-dark`, `--primary-darker`, `--input-bg`, `--card-shadow`,
`--scrollbar-track`, `--scrollbar-thumb`, `--hover-overlay`, `--danger-bg`,
`--danger-text`, `--danger-border`.

### Animations

- **Fade In/Out** - Cho tooltips và popups
- **Scale** - Cho hover effects trên icons
- **Slide In** - Cho thông báo thành công
- **Spinner** - Loading animation 12-dot CSS spinner
- **Đang dịch trang** - vòng xoay 10px (`.ait-translation-pending`) sau mỗi đoạn đang gửi dịch, gỡ khi có bản dịch

---

## 🔒 Quyền Yêu Cầu (Permissions)

| Permission | Lý Do |
|------------|-------|
| **storage** | Lưu cài đặt (sync), install token (local), draft side panel (session) |
| **contextMenus** | Tạo menu "Dịch với AI Translator" khi right-click |
| **activeTab** | Truy cập tab hiện tại để lấy văn bản đã chọn |
| **scripting** | Đọc selection khi dùng context menu; chèn content script vào tab mở trước khi cài/cập nhật |
| **sidePanel** | Mở khung dịch văn bản (Chrome 116+) |

---

## 🐛 Xử Lý Lỗi

Extension xử lý các trường hợp lỗi sau:

| Lỗi | Xử Lý |
|-----|-------|
| **Mạng không ổn định (hover)** | Ẩn tooltip, không hiển thị lỗi |
| **Bôi đen / menu chuột phải lỗi** | Ẩn spinner, hiện hộp thông báo góc dưới trang bằng ngôn ngữ UI (ví dụ "Bạn dịch hơi nhiều, thử lại sau 20 giây.") |
| **Dịch cả trang bị giới hạn (429) hoặc lỗi mạng** | Hộp thông báo trong trang, popup hiện dòng lỗi và "Tạm dừng vì giới hạn, tiếp tục sau N giây"; scheduler tự gửi lại batch sau thời gian server báo, tối đa 3 lần |
| **Khung dịch văn bản lỗi** | Banner đỏ với thông báo theo mã lỗi (mạng, quá dài, giới hạn, hết hạn mức ký tự) |
| **Văn bản quá dài** | Giới hạn 249 ký tự cho hover translate |
| **Ngôn ngữ nguồn = đích** | Không hiển thị tooltip (tránh dịch thừa) |
| **Facebook blocked** | Tự động tắt hover translate trên facebook.com |

---

## 🚀 Tối Ưu Hiệu Năng

- **Debounce** - Hover translate có delay 200ms
- **Cache** - Lưu bản dịch gần nhất để tránh gọi API lại
- **Lazy Loading** - Tooltip chỉ tạo khi cần
- **Event Delegation** - Sử dụng một listener cho nhiều elements
- **RequestAnimationFrame** - Smooth positioning cho tooltip

---

## 🤝 Đóng Góp

Mọi đóng góp đều được hoan nghênh! Hãy:

1. **Fork** repository này
2. Tạo **branch** mới (`git checkout -b feature/TinhNangMoi`)
3. **Commit** thay đổi (`git commit -m 'Thêm tính năng mới'`)
4. **Push** lên branch (`git push origin feature/TinhNangMoi`)
5. Tạo **Pull Request**

### Báo Lỗi

Nếu gặp lỗi, vui lòng tạo [Issue](https://github.com/vuhai2002/AITranslatorExtension/issues) với:
- Mô tả lỗi chi tiết
- Các bước tái tạo lỗi
- Screenshots (nếu có)
- Phiên bản Chrome và OS

---

## 📄 Giấy Phép

Dự án này được phát hành dưới giấy phép **MIT License**.

---

## 👨‍💻 Tác Giả

**Vũ Hải**

- 🌐 Website: [vuhai.io.vn](https://vuhai.io.vn)
- 🐙 GitHub: [@vuhai0912](https://github.com/vuhai0912)

---

<p align="center">
  Made with ❤️ in Vietnam 🇻🇳
</p>

<p align="center">
  <a href="#-ai-translator---chrome-extension">⬆️ Quay lại đầu trang</a>
</p>
