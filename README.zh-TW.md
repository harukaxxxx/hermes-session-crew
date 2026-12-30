<p align="center"><img src="assets/sessioncrew-hero.png" width="100%" alt="復古編輯插畫：團隊整理不同 profile 的對話"></p>

<h1 align="center">SessionCrew</h1>

<p align="center"><strong>多個 profile，各自的對話，一處掌握。</strong></p>

<p align="center"><a href="README.md">English</a> | <strong>繁體中文</strong></p>

<p align="center"><a href="#功能">功能</a> · <a href="#安裝與需求">安裝</a> · <a href="#基本使用">使用</a></p>

SessionCrew 是一個 Hermes Desktop 插件，讓你在一個側邊面板查看不同 profile 的工作階段。選取頭像後，就能開啟該 profile 的對話、建立新對話，或查看與它有關的專案。適合同時使用多個 Hermes profile、不想反覆切換清單的人。

## 功能

- **以 profile 瀏覽對話**：點選頭像查看近期工作階段；清單與原生工作階段清單同源，讀取 Hermes 儲存的項目並依最後活動排序；沒有訊息的對話與內部執行（單次執行、子代理、推播投遞等）不列出。壓縮鏈使用鏈上最新活動；沒有時間的項目排在已知時間之後並保留來源順序。活動中繼資料無法取得或驗證時，清單顯示錯誤與重試，而不將來源順序當作排序成功。排序與未讀完成提醒互不相依。可開啟既有對話，或在 Home 與相關專案中建立對話。
- **標籤與工作階段操作**：每個工作階段的「⋮」選單可設定一個手動標籤，顯示在專案名稱後面。預設為進行中、待回覆、已完成；可在 SessionCrew 設定頁新增、改名、換顏色或移除（最多 10 個，每個名稱最多 16 字）。設定頁也能開啟「新對話自動加上標籤」（預設關閉）：在 Hermes App 開始新對話並送出第一則訊息時，會加上選定的標籤。開啟對話後，輸入框上方會列出所有標籤，未選的顯示灰色，點一下就會設定並上色；寬度不足時，會收成一個選單按鈕。再選一次目前的標籤就會清除；點選「工作階段」標題旁的標籤數量，可以只看該標籤。標籤是你自己的註記，不會隨 profile 的執行狀態改變。同一個選單也能重新命名、釘選、標記為已讀或未讀、複製 ID、分支，以及確認後刪除。釘選的工作階段排在清單最前面；雙擊頭像仍會開啟最近活動的工作階段。
- **查看與建立專案**：列出與所選 profile 的工作階段有關的專案，也能瀏覽 gateway 上的資料夾、建立資料夾並新增專案。建立後，非空白的專案點子會儲存為主要資料夾中的 `IDEA.md`，不覆寫既有檔案。
- **觀察狀態**：顯示可取得的工作、等待、離線等狀態；資料不足時顯示未知。頭像旁的活動數量只代表觀察到的部分，不是所有執行工作的完整計數。
- **工作階段活動與徽章**：可驗證的執行中 turn 與部分背景工作顯示仿原生流動細邊；等待輸入顯示手掌，未讀完成顯示紅點。等待狀態優先顯示，但不清除未讀狀態。未知不等於閒置；backend 僅比對 ID 所屬資料庫，不讀取訊息。
- **完成提醒**：觀察到新的已完成工作時顯示紅點，可以開啟對話或使用「全部已讀」確認。這不是完整的未讀通知：中斷期間或來源不完整的完成可能漏掉。「全部已讀」確認目前連線中可驗證來源內所選 profile 已知的未讀完成，包括清單中尚未載入的工作階段；不會將其他 profile 標記為已讀。
- **個人化顯示**：可依狀態編輯短句，並在設定中控制可見 profile、離線 profile 與 cron 對話。關閉「顯示頭像」後，頭像會改為名字的第一個字；中日韓名稱以空格分隔姓名時，取空格後的名字。中日文字以 Kaisei Tokumin 顯示。Cron 工作階段預設隱藏，可在設定中顯示；既有儲存選擇會保留。介面提供英文和繁體中文；不支援翻譯 API 的 Desktop 版本會回退英文。

## 安裝與需求

SessionCrew 包含 Desktop 介面與自己的 Python backend，兩者都需要。backend 需要 [`plugin.yaml`](plugin.yaml) 列出的 `ruamel.yaml` 依賴，以及提供所需公開插件 API 的 Hermes 環境。最低需求為 Hermes 1.0.8（`requires_hermes: >=1.0.8`）；受控相容與 owner 路由測試不代表已完成 live 路由驗收。Catalog 收錄仍須通過官方 CI 與維護者審查。

插件 ID 為 `sessioncrew`。請參照 [Hermes 插件安裝說明](https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins)，檢視並安裝本倉庫的插件套件。安裝後需在 **Hermes Market → Plugins**（舊版介面為 **Capabilities → Plugins**）啟用 SessionCrew 介面，並在需要提供資料的各 profile 分別啟用本插件的 backend；只啟用介面不足以提供 backend 資料。

## 基本使用

1. 在 Hermes Desktop 開啟 SessionCrew 面板，選取一個 profile 頭像。
2. 點選工作階段以開啟對話；使用面板中的新增按鈕，可在 Home 或所列專案建立對話。
3. 開啟專案清單可查看相關專案，或選擇新增專案並挑選 gateway 上的資料夾。
4. 在 **Settings → Plugins → SessionCrew** 調整顯示選項；點選氣泡中的短句可編輯目前狀態的文字。

若建立對話時顯示失敗，請先檢查原生工作階段清單：請求可能已成功但回覆遺失，直接重試可能建立重複對話。連線、資料或權限不可用時，介面會顯示錯誤或未知；不會改讀本機資料來冒充遠端結果。

## 資料與權限

- backend 會依已授權的 profile 讀取 Hermes 資料根中的 profile 設定、狀態與工作階段中繼資料，以顯示名稱、狀態和完成提醒。完成快照不讀取對話訊息內容；對話與專案清單則透過 Hermes 的介面取得。最近工作階段來自宿主的已儲存工作階段清單，依其活動時間排序；該介面也會回傳其他中繼資料與預覽文字，SessionCrew 不顯示、不寫入查詢快取，也不轉送這些文字。
- 資料夾選擇器從 gateway 的 Hermes 資料根開始，但可以瀏覽該程序有權存取的其他絕對路徑，並在可寫入位置建立資料夾。它會揭露資料夾名稱，不是限定於 Hermes 根目錄的沙箱；不讀取檔案內容、不跟隨 symbolic link。目前僅實作 POSIX 路徑。
- 顯示設定與短句保留在各 client。使用新版 backend 時，連到同一個 gateway 的 client 會同步完成未讀紅點與已讀狀態；不同 gateway 各有自己的帳本。舊版 backend 仍使用 client 本機的完成提醒紀錄。
- Gateway 將各 profile 的完成游標、缺口識別資訊、未讀事件的序號與雜湊、工作階段與群組 ID、來源、類別、觀察時間和最後清除時間，存在 Hermes 根目錄下的 `plugin-data/sessioncrew/unread-completions-v1.sqlite3`。不含訊息內文，也不影響手動標記未讀。每個 profile 從第一次取得可用快照的當下起算，不帶入舊紅點。已觀察到的未讀可保留超過 24 小時；如果超過 24 小時沒有任何 client 開啟，未被觀察到的完成可能漏掉。資料集重建或日誌失去連續性時，該 profile 的提醒可能重設。帳本上限為 5,000 筆事件及 500,000 個 JSON 字元；新批次放不下時會顯示涵蓋不完整，保留舊清單，直到騰出空間或日誌失去連續性。
- 標籤清單，以及所有 profile 的對話標籤與手動未讀標記，集中存放在 gateway 主機上 Hermes 資料根的 `plugin-data/sessioncrew/session-marks-v1.sqlite3`，連到同一個 gateway 的裝置都會看到相同內容。每筆只記錄 profile 名稱、session ID、標籤、未讀標記與更新時間。移除標籤時，會同時從所有使用它的工作階段取消。為了自動加上標籤，即使狀態觀察關閉，agent 端插件仍會註冊 `pre_llm_call` hook；它只在 App 對話的第一個回合讀取標籤設定與該工作階段的中繼資料，不使用訊息內容。檔案最多保存 2,000 筆，會保留到你清除為止；工作階段刪除後，下次在同一個 profile 儲存標記時會移除它的紀錄。儲存標記時，backend 會以唯讀方式在已發現 profile 的資料庫中查找該 session ID。
- 重新命名、釘選與分支透過 Hermes 的 `session.mutate` gateway 方法直接修改工作階段；標記為已讀或未讀時，也會同步更新 Hermes 自己的未讀狀態。分支請求沒有收到回覆時，SessionCrew 不會重送，因為分支可能已經建立。
- 刪除也使用同一個方法，且無法復原：Hermes 會一併移除該工作階段的訊息、較早的壓縮段落與子代理紀錄。工作階段仍在執行或有排隊中的工作時，Hermes 會拒絕刪除。刪除的若是目前開著的工作階段，SessionCrew 會改開該 profile 最近的工作階段；沒有其他工作階段時則開新對話。
- 狀態觀察需逐一 profile 以 `observe_status` 插件設定開啟（預設關閉）。開啟後，agent 端插件會註冊八個 hook（`pre_llm_call`、`on_session_end`、`on_session_prompt`、`on_session_prompt_settled`、`on_human_input_request`、`on_human_input_resolved`、`subagent_start`、`subagent_stop`），只在該 profile 的 `plugin-data/sessioncrew/status-v1.sqlite3` 記錄 session ID、雜湊後的回合／提示／子代理識別碼、事件種類、結果與時間。不保存提示內容、工具參數、目標、模型輸出或 token。紀錄會自動過期（進行中的證據在數分鐘內過期，完成紀錄最多保留 24 小時）。即使沒有新寫入，讀取時也不會回傳過期的完成紀錄；下次寫入時會移除這些資料。關閉觀察後不再新增狀態事件，既有紀錄仍照原期限保留。backend 讀取已發現 profile 的紀錄，並搭配 Hermes 公開的唯讀 persistence reader 與 gateway liveness API，不直接查詢 Hermes 的資料表。
- 已開啟觀察且紀錄可信、完整的 profile，由 backend 直接判定工作中、等待或閒置，前端採用這個結果，不再查詢該 profile。遇到沒有寫入結束時間的紀錄，backend 會用 Hermes 的 session turn lease 判斷：仍持有 lease 的工作不論執行多久都算進行中，沒有 lease 的工作在五分鐘後視為結束。無法讀取 lease 狀態時，不會據此判定閒置。其他 profile 則由前端改查原生即時工作階段與子代理清單；兩者的資料都必須齊全，而且即時清單為空時，只有在紀錄可信時才視為閒置，因為 Hermes 會從清單移除未檢視的閒置工作階段。為確認觀察設定仍然有效，backend 與 hook 會讀取各 profile 的 `config.yaml`，但只使用 `sessioncrew` 是否啟用與 `observe_status` 的值；修改其他設定不影響閒置判定。背景工作資訊不完整不會單獨阻擋閒置；實際觀察到的背景工作仍會顯示為等待。gateway 能推送時，hook 寫入後會傳送不含資料的更新提示；未送達時仍可透過輪詢更新。
- 為判斷等待送達的背景工作，backend 可能讀取 profile 的 `processes.json` 檢查點，並查詢程序存活狀態與啟動時間；資訊不可用時視為未知。
- 關閉「顯示頭像」且要顯示的中日文字沒有內建時，client 會向 Google Fonts（`fonts.googleapis.com` 與 `fonts.gstatic.com`）下載該字的字形。請求只包含缺少的字，不含姓名或 profile ID；下載失敗時改用系統字型。顯示頭像時不會發出字型請求。
- 使用專案點子生成功能時，專案名稱會送至所選 profile 的模型；網路與資料處理取決於該 profile 的模型供應商設定。插件不自行讀取憑證、不執行 shell、不另開 HTTP listener、不自我更新，也沒有遙測。Hermes 本身可能按需啟動 profile plugin-host 子行程。

## 限制

- 訊息平台提供個別顯示控制與「全部顯示／全部隱藏」快捷操作；同一份用戶端設定跨 profile 與連線共用，同時套用於泡泡及未讀紅點。「近期觀察到的平台」取自成功的近期工作階段查詢及可用的完成快照列（包含截斷的快照），不代表已連線平台清單；其餘支援平台收在「其他平台」。預設全部顯示，舊版全部隱藏設定會保留原先隱藏的來源。未讀紀錄會保留，重新顯示平台後提醒恢復。未知、缺少、衝突或未辨識來源會保守顯示，不依標題猜測。明確操作「全部已讀」仍包含隱藏紀錄；執行與等待狀態不受影響。

- 狀態與活動數量是有限範圍的觀察；未知或未觀察到活動不等於沒有工作。
- 由 backend 直接判定的 profile，列狀態也取自同一份結果。其他情況下，列狀態需要連線正常、同名且唯一的 owner route，以及符合 authority 形狀的 `session.active_list`：ID 等於 `session_key`，非空 `source` 與唯一歸屬的資料庫紀錄一致。受檢查 Hermes 版本的 authority 由持久 live entry 產生此形狀；跨 profile 的舊版列表沒有 `source`，即使 fallback ID 等於 key 也不足以證明。這是版本限定的形狀檢查，並非 producer 明確認證。嚴格 inventory 遇到不支援的 profile 項目或無法讀取的資料庫即不顯示；重複 ID、source 或 owner 不符、紀錄缺失、資料過期或請求失敗亦不顯示。不推測 lineage 別名。`subagent.roster` 背景工作僅在已識別且非等待的 active 列顯示；starting 本身不是執行中。這些觀察不涵蓋所有原生狀態或背景工作，尚未 live 驗證。
- 對話清單最多涵蓋每個 profile **最近建立**的 500 個工作階段，另加已釘選的項目。這是 Hermes 開放給插件的上限，無法再取下一頁；SessionCrew 不列出的內部執行也會占用名額。工作階段超過此數的 profile，較早建立的對話即使最近有活動也不會列出或計入數量，標籤本身會保留；可將它釘選，或從原生工作階段清單開啟。
- 完成提醒不是可重播的事件日誌；來源截斷、無法讀取或連線中斷時可能漏報。⚠️ 提示來源出錯時可手動重試。
- 隱藏 Cron 時，已確認來自 Cron 的完成不計入 profile 紅點，但不會標記已讀；重新顯示後提醒會恢復。已確認的 `oneshot` 完成不計入 profile 或工作階段列紅點，且不受該設定影響；未讀紀錄與明確確認操作仍保留。來源未知或衝突時保守保留紅點。舊 backend 若未提供工作階段來源，更新並重新載入 backend 前無法篩除這些提醒。「全部已讀」仍包含所選 profile 的已知 Cron 與 oneshot 完成。
- 資料夾操作及點子儲存會修改 gateway 檔案系統。點子上限為 65,536 UTF-8 bytes，絕不覆寫既有的 `IDEA.md`；相同內容重試可確認儲存，不同內容或結果不明時會保留文字供複製或只重試儲存點子。重試前請先檢查實際檔案；目錄忙碌時會回報錯誤而不等待。
- 點子寫入會檢查 runtime 和目錄 identity，拒絕 symbolic link、hardlink、常見憑證目錄及 Hermes 管理根目錄，並讀回檔案確認。這些檢查不是沙箱：其他程序仍可移動目錄或修改檔案，而鎖只約束配合的寫入者。backend 回顯 project ID 與 owner，但不獨立認證專案歸屬；owner RPC 與 REST 是否指向同一檔案系統、包括連線變更在內的路由尚未 live 驗證，已送出的請求仍可能與 scope 變更競爭。若建立完成前連線變更，對話框會保留已知專案及文字，不跨 scope 儲存。

## 開發

Desktop 入口是 [`desktop/plugin.js`](desktop/plugin.js)，backend 是 [`dashboard/plugin_api.py`](dashboard/plugin_api.py)。受控測試入口為 [`tests/run-controlled.mjs`](tests/run-controlled.mjs)：需要既有 Hermes checkout、JavaScript 依賴、Python 環境、Chrome，以及 repo 外的 scratch 目錄。設定 `HERMES_CHECKOUT`、`CHROME_PATH` 和 `RAIL_TEST_SCRATCH` 後，以 Node 22 執行 `node tests/run-controlled.mjs`。

語法與模擬測試、catalog validator、真實 Desktop／backend 驗收及官方 catalog 審查是分開的關卡，任一項通過都不能代表其他項通過。此候選版本的 live 路由與 Desktop／backend 驗收及官方審查尚未完成；提交前須審查 validator 的安全與 Desktop surface 警告。

## 授權

SessionCrew 自有程式碼依 [MIT License](LICENSE) 授權。第三方素材與程式碼的來源和條款見 [Office 授權通知](dashboard/OFFICE-LICENSE)、[Hermes 資料夾選擇器授權通知](desktop/HERMES-REMOTE-PICKER-LICENSE)、[Hermes spinner 授權通知](desktop/HERMES-SPINNER-LICENSE)、[Hermes 列邊框授權通知](desktop/HERMES-ARC-LICENSE)及 [Kaisei Tokumin 字型授權](desktop/KAISEI-TOKUMIN-LICENSE)。
