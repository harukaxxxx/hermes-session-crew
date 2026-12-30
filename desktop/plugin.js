import * as sdk from '@hermes/plugin-sdk'
import { host, useValue, useQuery, Popover, PopoverContent, PopoverTrigger } from '@hermes/plugin-sdk'
import * as React from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const { useState, useEffect, useRef, useCallback, useSyncExternalStore, createContext, useContext }=React

// Plugin-owned copy; zh-hant is the SDK normalized ID for zh-TW.
const messages = {
  "en": {
    sessionActivity: { waiting: 'Waiting for input' },
    project: {
      open: "▦ Open project",
      home: "Home",
      title: "Project",
      name: "Project name",
      loadFailed: "Could not load projects",
      loading: "Loading projects…",
      idea: "Project idea",
      ideaCreative: "Create a tool to collect creative inspiration",
      createDescription: "Create a project for the selected profile without switching the current profile or project.",
      inProgress: "Creation or opening in progress",
      ideaExplore: "Create a tool for exploring and sharing places",
      ideaHabits: "Create a simple habit tracker",
      unknownList: "Creation outcome unknown; check the project list first",
      unknownWarning: "Creation outcome unknown. Check the selected profile's native project list first. This safeguard exists only in memory and is cleared on reload or Rail remount; do not create again without checking.",
      ideaNotes: "Build a tool to organize notes",
      new: "New project",
      newForProfile: "New project for this profile",
      uncategorized: "Uncategorized",
      untitled: "Untitled project",
      empty: "No projects",
      generating: "Generating…",
      generateIdea: "Generate idea (using the selected profile's LLM)",
      ideaLearning: "Build a tool to organize learning resources",
      ideaTools: "Build a tool to solve everyday problems",
      nameFoldersRequired: "Enter a name and select at least one folder",
      folders: "Folders (the first is primary)",
      loadingList: "Loading projects…",
      refreshIdeas: "Refresh idea suggestions",
      retry: "Retry projects",
      ideaCopyHelp: "Nonblank ideas are saved as IDEA.md in the primary folder after project creation, without overwriting existing files.",
      ideaSaveFailure: error => `IDEA.md was not confirmed saved: ${error}. Your text remains here; inspect the file before retrying.`,
      ideaSaved: "IDEA.md saved and verified.",
      ideaScopeLost: "Project created, but the connection changed and the idea was not saved. Copy your text before closing.",
      ideaRetry: "Save idea only",
      ideaCategoryHabits: "🌱 Habits",
      ideaCategoryCreative: "🎨 Creation",
      ideaCategoryLearning: "📚 Learning",
      ideaCategoryNotes: "📝 Notes",
      ideaCategoryExplore: "🗺️ Explore",
      ideaCategoryTools: "🧰 Tools",
      ideaFailure: error => `Idea generation failed: ${error}`,
      refreshFailure: (id, error) => `Created ${id}, but the project list could not refresh: ${error}; retry only refreshes and will not recreate it.`,
      unknownFailure: error => `Creation outcome unknown. Check the selected profile's native project list first; reloading clears the in-memory safeguard. ${error}`,
      newForOwner: owner => `New project (${owner})`,
      created: (label, id) => `Project created: ${label} (${id})`,
      menu: label => `Project actions for ${label}`,
      rename: "Rename", appearance: "Appearance", copyPath: "Copy path", delete: "Delete",
      actionTarget: (label, owner) => `Project “${label}” · profile ${owner}`,
      deleteTarget: (label, owner) => `Remove “${label}” from profile ${owner}? This deletes the project record and its folder associations, not the folders or conversations.`,
      routeUnverified: "The project owner could not be verified on this route.",
      readFailed: "Could not verify the stored project. No change was sent.",
      changeUnknown: label => `Could not confirm the change to “${label}”. Check its status before trying again.`,
      actionRefreshFailed: label => `The change to “${label}” was acknowledged, but the project list could not be refreshed.`,
      checkChange: "Check change status",
      copyFailed: "Could not copy the project path.",
      clearColor: "Clear color", clearIcon: "Clear icon", icon: "Project icon",
    },
    common: {
      primary: "Primary",
      save: "Save",
      cancel: "Cancel",
      create: "Create",
      creating: "Creating…",
      routeLookup: "Route lookup",
      loadMore: "Load more",
      connectionNotReady: "Connection not ready",
      retry: "Retry",
      retryRefresh: "Retry refresh",
      close: "Close",
      closePanel: "Close panel",
      avatar: "Avatar",

      creationFailure: error => `Creation failed: ${error}`,
    },
    settings: {
      cronHelp: "Cron is identified only by session source; sessions without a source remain visible.",
      botChatHelp: "Shows each profile's Bot Chat in recent sessions and unread dots. Group chat internals stay hidden.",
      recentSessionCount: "Recent sessions",
      messagingHelp: "Choose which messaging sessions appear in bubbles and unread dots. Unknown sources remain visible; unread records are preserved.",
      platforms: "Messaging platforms",
      observedPlatforms: "Recently observed platforms",
      partiallyShown: "Partially shown",
      otherPlatforms: "Other platforms",
      showAllPlatforms: "Show all",
      hideAllPlatforms: "Hide all",
      offlineHelp: "Only definitely offline profiles are hidden; profiles with unknown status remain visible.",
      visibleProfiles: "Visible profiles",
      storageHelp: "Settings are saved on this client and shared across connections; new profiles are visible by default.",
      profileList: "Profile list",
      profileUnavailable: "Profile list unavailable",
      profileLoadFailed: "Could not load profile list",
      saveFailed: "Could not save settings; try again",
      readFailed: "Could not read settings",
      loadingProfiles: "Loading profiles…",
      hideOffline: "Hide offline profiles",
      showCron: "Show Cron sessions",
      showBotChat: "Show Bot Chat",
      showAvatars: "Show avatars", avatarsHelp: "When off, each profile shows one character of its name instead of its picture. A Chinese or Japanese character that is not built in is downloaded from Google Fonts.",
      developerMode: "Developer mode", developerHelp: "Show elapsed time on profile avatars when idle, an input wait, or a completion has been observed.",

      profilesUnknown: "Profiles unavailable · state unknown",
      noProfiles: "No profiles available",
      labels: "Session labels",
      labelsHelp: "Every device connected to this Hermes shares these labels. Removing a label also takes it off its conversations.",
      labelsLoading: "Loading labels…",
      labelsOutdated: "To use this setting, switch SessionCrew off and on again on the plugins page.",
      labelsUnreachable: "Labels are unavailable because the SessionCrew backend cannot be reached.",
      newLabel: "New label", addLabel: "Add label", removeLabel: "Remove",
      labelLimit: count => `You can have up to ${count} labels.`,
      labelName: name => `Name of “${name}”`,
      labelColor: (name, color) => `Color of “${name}”: ${color}`,
      chooseLabelColor: name => `Choose a color for “${name}”`,
      removeLabelNamed: name => `Remove “${name}”`,
      removeLabelConfirm: (name, count) => `“${name}” is on ${count} ${count === 1 ? "conversation" : "conversations"}. Removing it takes the label off.`,
      labelFailure: error => `Could not save the label change: ${error}`,
      autoLabel: "Label new conversations automatically",
      autoLabelHelp: "When you start a new conversation in Hermes and send the first message, the chosen label is added automatically. Conversations from schedules, subagents and messaging platforms are not affected.",
      autoLabelChoice: "Label for new conversations",
      colors: { red: "Red", orange: "Orange", yellow: "Yellow", green: "Green", cyan: "Cyan", blue: "Blue", purple: "Purple", pink: "Pink", gray: "Gray" },
    },
    status: {
      waitingQuote: "I'm waiting for your reply., I still need a few more details from you., I'll pause here until you confirm., I'll pick this up after you reply., Let me know what to do next.",
      workingLabel: "Working",
      thinkingWords: "pondering,contemplating,musing,cogitating,ruminating,deliberating,mulling,reflecting,processing,reasoning,analyzing,computing,synthesizing,formulating,brainstorming",
      offlineQuote: "I'm offline right now., Temporarily offline., I'm away at the moment., Let's talk when I'm back online., Check back later to see if I'm around.",
      idleQuote: "I'm free right now., You can reach me if you need anything., I'm not busy right now., Feel free to send me a new task., I can take the next task.",
      onlineUnobservedQuote: "I'm online., I'm connected., I'm here., I've got a connection., I'm online now.",
      workingQuote: "I'm busy right now., I'm still working on this., I'm on it. Give me a moment., It's not done yet. I'll keep going., Let me work on this first.",
      unknownQuote: "My status is still unclear., I can't report my status yet., My status isn't showing right now., I don't have a status to report yet., I'm not sure whether I'm online yet.",
      saveFailed: "Could not confirm all saves. Try again.",
      savePartial: "Other changes were saved.",
      readFailed: "Could not read some quotes. Reopen the panel to retry.",
      quoteHelp: 'Separate phrases with an ASCII comma (,), for example: Ready, Back soon. Clear a field to restore its default.',

      working: "working",
      waiting: "waiting",
      idle: "idle",
      onlineUnobserved: "online",
      historicalIdle: "Elapsed since last confirmed idle; current activity unknown",
      observedIdle: "Elapsed since work was observed to end; other activity may be unknown",
      observedSessionIdle: "Elapsed since an owned session was observed idle; other activity may be unknown",
      lastActivityElapsed: "Elapsed since last recorded session activity; idle not confirmed",
      inputWaitElapsed: "Elapsed since the current input wait was first observed",
      unreadCompletionElapsed: "Elapsed since an unread completion was observed; idle not confirmed",
      offline: "offline",
      unknown: "unknown",
      railReason: {
        pending: "Waiting for the first status response",
        unavailable: "Status source unavailable",
        requestError: "Status request failed",
        expired: "Status response expired",
        missing: "Status response has no row for this profile",
        malformed: "Malformed status row for this profile",
        duplicate: "Duplicate status rows for this profile",
        backendUnknown: "Backend reported an unknown status",
        lastSuccess: time => `Last successful status response: ${time}`,
      },
      label: value => `Status: ${value}`,
      editTitle: "Edit status quote",
      profileAria: (name, state, unread, activity, metadata) => `${name} · state ${state}${unread ? " · unread completions" : ""}${activity ? ` · ${activity}` : ""}${metadata ? ` · ${metadata}` : ""}`,
    },
    completion: {
      markAllRead: "Mark all read",
      unavailable: "Completion source unavailable",
      rebuilt: "Completion source discontinuity; baseline rebuilt",
      unread: "Completed and unread",
      saveFailed: "Could not save completion records",
      partial: "Some completion sources are unavailable or exceed the limit",
      profilePartial: "Completion source unavailable for some profiles",
    },
    errors: {
      responseFormat: "Unsupported response format",
      completionEventFormat: "Unsupported completion snapshot event format",
      completionSourceFormat: "Unsupported completion snapshot source format",
      completionSnapshotFormat: "Unsupported completion snapshot format",
      completionDataFormat: "Unsupported completion snapshot data format",
      projectFormat: "Unsupported project response format",
      projectNoPath: "Project has no available folder path",
      sessionFormat: "Unsupported session response format",
      missingProjectId: "Creation response lacks a project ID; outcome unknown",
      rootChangedDialog: "Backend root changed; reopen the dialog",
      rootChangedBrowser: "Backend root changed; reopen the browser",
      routeNotUnique: "Could not find a unique profile route",
      unknown: "Unknown error",
      projectUiUnsupported: "This version lacks the public route or UI components needed to create a project",
      statusFormat: "Unsupported status source format",
      emptyGeneration: "Generation returned no content",
      backendUnavailable: "Current connection's backend is unavailable",
      folderFormat: "Unsupported folder response format",
      routeFormat: "Unsupported route list format",
      connectionChanged: "Connection changed",
      routeLoadFailure: error => `Could not load profile route: ${error}`,
      timeout: label => `${label} timed out`,
    },
    activity: {
      childDisclaimer: "Queued or recent child-agent activity is not proof of execution.",
      observed: count => `Observed ${count} active turns; only verifiable native active-turn leases are covered. Work may be missing; this is not all work.`,
    },
    folder: {
      unknownShort: "Creation outcome unknown; check the folder first",
      unknownRetry: "Creation outcome unknown; check first and do not retry.",
      create: "Create folder",
      new: "New folder",
      description: "Browse folders accessible to the current gateway backend, not this device's local filesystem.",
      browse: "Browse folders",
      backendUnavailable: "Current connection's folder backend is unavailable; reopen and check the connection.",
      invalidName: "Enter a valid folder name",
      name: "Folder name",
      hierarchy: "Folder hierarchy",
      loadingRoot: "Loading root folder…",
      selectCurrent: "Select current folder",
      choose: "Choose folder",
      loadFailure: error => `Could not load folders: ${error}`,
      unknownFailure: error => `Creation outcome unknown. Check the folder first; do not retry automatically. ${error}`,
      remove: path => `Remove ${path}`,
    },
    session: {
      heading: "Sessions",
      markAllRead: "Mark all as read",
      openLatest: "Open latest",
      loadingLatest: "Loading latest...",
      noRecentSessions: "No recent sessions",
      quickCreate: "Quick create",
      limit: "Showing at most 200 fetched items",
      untitled: "Untitled",
      findingRoute: "Finding profile route…",
      empty: "No sessions",
      loading: "Loading sessions…",
      retryOpen: "Retry opening",
      createUnconfirmed: "Session creation could not be confirmed. Check this profile’s session list and open the session if it appears. Quick create and project launches are paused for this profile until SessionCrew reloads.",
      showMore: "Show more sessions",
      openFailure: error => `Could not open: ${error}; try again`,
      loadFailure: error => `Could not load sessions: ${error}`,
      refreshFailure: error => `Could not refresh sessions. Showing the previous list: ${error}`,
      createdOpenFailure: (id, error) => `Created ${id}, but opening failed; retry only opens it: ${error}`,
      newInProject: project => `New conversation in ${project}`,
      labels: { in_progress: "Doing", needs_reply: "To reply", done: "Done" },
      addLabel: "Session label",
      currentLabel: label => `Label: ${label}`,
      showLabel: (label, count) => `Show only ${label} (${count})`,
      menu: title => `Session actions for ${title}`,
      rename: "Rename", pin: "Pin", unpin: "Unpin", markUnread: "Mark as unread", markRead: "Mark as read", copyId: "Copy ID", branch: "Branch", delete: "Delete",
      pinned: "Pinned", unread: "Unread",
      renameTitle: "Rename session", name: "Session name",
      deleteTitle: "Delete session?",
      deleteTarget: title => `This will permanently delete “${title}”. This cannot be undone.`,
      deleting: "Deleting…", deleted: "Session deleted",
      actionTarget: (title, owner) => `Session “${title}” · profile ${owner}`,
      labelFailure: error => `Could not save the label: ${error}`,
      unreadFailure: error => `Could not save the read state: ${error}`,
      renameFailure: error => `Could not rename the session: ${error}`,
      pinFailure: error => `Could not change the pin: ${error}`,
      branchFailure: error => `Could not branch the session: ${error}`,
      branchUnknown: error => `The branch may have been created, but no reply arrived. The list was refreshed; check it before branching again. ${error}`,
      deleteFailure: error => `Could not delete the session: ${error}`,
      deleteBusy: () => "This session is still running or has queued work. Stop it, then delete it.",
      deleteUnknown: error => `The session may have been deleted, but no reply arrived. The list was refreshed; check it before deleting again. ${error}`,
      copyFailure: error => `Could not copy the session ID: ${error}`,
    },
  },
  "zh-hant": {
    sessionActivity: { waiting: '等待輸入' },
    project: {
      open: "▦ 開啟專案",
      home: "主頁",
      title: "專案",
      name: "專案名稱",
      loadFailed: "專案無法載入",
      loading: "專案載入中…",
      idea: "專案點子",
      ideaCreative: "建立創作靈感收集工具",
      createDescription: "建立屬於所選設定檔的專案；不切換目前設定檔或專案。",
      inProgress: "建立或開啟進行中",
      ideaExplore: "建立探索和分享地點的工具",
      ideaHabits: "建立簡單的習慣追蹤工具",
      unknownList: "建立結果未知，請先核對專案清單",
      unknownWarning: "建立結果未知，請先核對正確設定檔的原生專案清單。此防護僅存於記憶體；重新載入或 Rail 卸載重建後會清除，請勿未核對就再次建立。",
      ideaNotes: "打造一個整理筆記的工具",
      new: "新增專案",
      newForProfile: "新增此設定檔的專案",
      uncategorized: "未分類",
      untitled: "未命名專案",
      empty: "沒有專案",
      generating: "生成中…",
      generateIdea: "生成點子（使用所選設定檔的 LLM）",
      ideaLearning: "製作學習資源整理工具",
      ideaTools: "製作解決日常問題的小工具",
      nameFoldersRequired: "請輸入名稱並選擇至少一個資料夾",
      folders: "資料夾（第一個為主要資料夾）",
      loadingList: "載入專案…",
      refreshIdeas: "重新整理點子建議",
      retry: "重試專案",
      ideaCopyHelp: "建立專案後，非空白點子會自動儲存為主要資料夾的 IDEA.md，不覆寫既有檔案。",
      ideaSaveFailure: error => `尚未確認儲存 IDEA.md：${error}。文字保留在此；重試前請檢查檔案。`,
      ideaSaved: "IDEA.md 已儲存並讀回確認。",
      ideaScopeLost: "專案已建立，但連線變更，點子未儲存。請在關閉前複製文字。",
      ideaRetry: "僅儲存點子",
      ideaCategoryHabits: "🌱 習慣",
      ideaCategoryCreative: "🎨 創作",
      ideaCategoryLearning: "📚 學習",
      ideaCategoryNotes: "📝 筆記",
      ideaCategoryExplore: "🗺️ 探索",
      ideaCategoryTools: "🧰 工具",
      ideaFailure: error => `點子生成失敗：${error}`,
      refreshFailure: (id, error) => `已建立 ${id}，專案清單刷新失敗：${error}；重試只會刷新，不會重建。`,
      unknownFailure: error => `建立結果未知，請先核對正確設定檔的原生專案清單；重新載入會清除記憶體防護。 ${error}`,
      newForOwner: owner => `新增專案（${owner}）`,
      created: (label, id) => `已建立專案：${label} (${id})`,
      menu: label => `「${label}」的專案操作`,
      rename: "重新命名", appearance: "外觀", copyPath: "複製路徑", delete: "刪除",
      actionTarget: (label, owner) => `專案「${label}」・設定檔 ${owner}`,
      deleteTarget: (label, owner) => `從設定檔 ${owner} 移除「${label}」？只會刪除專案記錄和資料夾關聯，不會刪除資料夾或對話。`,
      routeUnverified: "無法確認此路由所屬的專案設定檔。",
      readFailed: "無法核對已儲存的專案，未送出變更。",
      changeUnknown: label => `無法確認「${label}」的變更。請先檢查變更狀態再重試。`,
      actionRefreshFailed: label => `已收到「${label}」的變更回覆，但無法重新整理專案清單。`,
      checkChange: "檢查變更狀態",
      copyFailed: "無法複製專案路徑。",
      clearColor: "清除顏色", clearIcon: "清除圖示", icon: "專案圖示",
    },
    common: {
      primary: "主要",
      save: "儲存",
      cancel: "取消",
      create: "建立",
      creating: "建立中…",
      routeLookup: "路由查詢",
      loadMore: "載入更多",
      connectionNotReady: "連線尚未準備好",
      retry: "重試",
      retryRefresh: "重試刷新",
      close: "關閉",
      closePanel: "關閉面板",
      avatar: "頭像",

      creationFailure: error => `建立失敗：${error}`,
    },
    settings: {
      cronHelp: "僅依工作階段來源辨識 Cron，無來源時保留。",
      botChatHelp: "在近期工作階段與未讀紅點中顯示各 profile 的 Bot Chat；群組聊天的內部工作階段一律隱藏。",
      recentSessionCount: "近期工作階段",
      messagingHelp: "選擇要在泡泡及未讀紅點中顯示的訊息平台。來源未知時仍顯示；未讀紀錄會保留。",
      platforms: "訊息平台",
      observedPlatforms: "近期觀察到的平台",
      partiallyShown: "部分顯示",
      otherPlatforms: "其他平台",
      showAllPlatforms: "全部顯示",
      hideAllPlatforms: "全部隱藏",
      offlineHelp: "只隱藏確定離線的設定檔；狀態未知時仍會顯示。",
      visibleProfiles: "可見設定檔",
      storageHelp: "設定保存在此用戶端，所有連線共用；新設定檔預設顯示。",
      profileList: "設定檔清單",
      profileUnavailable: "設定檔清單不可用",
      profileLoadFailed: "設定檔清單無法載入",
      saveFailed: "設定無法儲存，請重試",
      readFailed: "設定無法讀取",
      loadingProfiles: "載入設定檔…",
      hideOffline: "隱藏離線設定檔",
      showCron: "顯示 Cron 工作階段",
      showBotChat: "顯示 Bot Chat",
      showAvatars: "顯示頭像", avatarsHelp: "關閉後不顯示圖片，改為顯示名字的第一個字。沒有內建的中日文字會從 Google Fonts 下載。",
      developerMode: "開發者模式", developerHelp: "有閒置、等待輸入或完成的觀察紀錄時，在設定檔頭像顯示經過時間。",

      profilesUnknown: "設定檔無法載入・狀態未知",
      noProfiles: "沒有設定檔",
      labels: "對話標籤",
      labelsHelp: "所有連線到這個 Hermes 的裝置共用這些標籤。移除標籤時，使用它的對話也會一併取消標籤。",
      labelsLoading: "載入標籤…",
      labelsOutdated: "請到外掛頁面將 SessionCrew 關閉再開啟，才能使用這項設定。",
      labelsUnreachable: "目前無法連上 SessionCrew 後端，暫時不能使用標籤。",
      newLabel: "新標籤", addLabel: "新增標籤", removeLabel: "移除",
      labelLimit: count => `最多只能有 ${count} 個標籤。`,
      labelName: name => `「${name}」的名稱`,
      labelColor: (name, color) => `「${name}」的顏色：${color}`,
      chooseLabelColor: name => `選擇「${name}」的顏色`,
      removeLabelNamed: name => `移除「${name}」`,
      removeLabelConfirm: (name, count) => `有 ${count} 個對話使用「${name}」，移除後會一併取消這些對話的標籤。`,
      labelFailure: error => `標籤變更無法儲存：${error}`,
      autoLabel: "新對話自動加上標籤",
      autoLabelHelp: "在 Hermes 開始新對話並送出第一則訊息時，自動加上選定的標籤。排程、子代理和通訊平台的對話不受影響。",
      autoLabelChoice: "新對話要加上的標籤",
      colors: { red: "紅色", orange: "橘色", yellow: "黃色", green: "綠色", cyan: "青色", blue: "藍色", purple: "紫色", pink: "粉紅色", gray: "灰色" },
    },
    status: {
      waitingQuote: "我在等你回覆。, 還需要你補充一下。, 我先停在這裡，等你確認。, 你回我之後，我再接著做。, 下一步等你說。",
      workingLabel: "工作中",
      thinkingWords: "pondering,contemplating,musing,cogitating,ruminating,deliberating,mulling,reflecting,processing,reasoning,analyzing,computing,synthesizing,formulating,brainstorming,思考,琢磨,沉思,推敲,斟酌,盤算,反思,處理,推理,分析,運算,整合,構思,腦力激盪",
      offlineQuote: "我現在不在線。, 暫時離線。, 這會兒不在。, 等我上線再聊。, 晚點再看看我在不在。",
      idleQuote: "我現在有空。, 有事可以找我。, 現在沒在忙。, 有新任務，可以交給我。, 我可以接下一件事。",
      onlineUnobservedQuote: "我在線上。, 我有連上。, 我在這裡。, 這邊有連線。, 我現在在線。",
      workingQuote: "我正在忙。, 這件事還在做。, 正在處理，稍等一下。, 還沒做完，我繼續。, 我先忙這件事。",
      unknownQuote: "我的狀態還不確定。, 我這邊還回報不了狀態。, 我的狀態暫時沒顯示。, 我這邊還沒有狀態可回報。, 先不確定我在不在線。",
      saveFailed: "部分短句未能確認儲存，請重試。",
      savePartial: "其他變更已儲存。",
      readFailed: "部分短句無法讀取，請重新開啟面板再試一次。",
      quoteHelp: '請用半形逗號 (,) 分隔短句，例如：準備好了, 稍後回來。清空欄位即可還原預設短句。',

      working: "工作中",
      waiting: "等待中",
      idle: "閒置",
      onlineUnobserved: "在線",
      historicalIdle: "自上次確認閒置起經過的時間；目前活動狀態未知",
      observedIdle: "自觀察到工作結束起經過的時間；其他活動可能未知",
      observedSessionIdle: "自觀察到此設定檔的工作階段閒置起經過的時間；其他活動可能未知",
      lastActivityElapsed: "距上次記錄的工作階段活動已過的時間；未確認閒置",
      inputWaitElapsed: "自首次觀察到目前等待輸入起經過的時間",
      unreadCompletionElapsed: "自觀察到未讀完成起經過的時間；未確認閒置",
      offline: "離線",
      unknown: "未知",
      railReason: {
        pending: "尚未收到第一次狀態回應",
        unavailable: "狀態來源不可用",
        requestError: "狀態請求失敗",
        expired: "狀態回應已過期",
        missing: "狀態回應缺少此角色的資料",
        malformed: "此角色的狀態資料格式無效",
        duplicate: "此角色有重複的狀態資料",
        backendUnknown: "後端回報狀態未知",
        lastSuccess: time => `上次成功收到狀態回應：${time}`,
      },
      label: value => `狀態：${value}`,
      editTitle: "編輯狀態短句",
      profileAria: (name, state, unread, activity, metadata) => `${name} · 狀態 ${state}${unread ? " · 有未讀完成" : ""}${activity ? ` · ${activity}` : ""}${metadata ? ` · ${metadata}` : ""}`,
    },
    completion: {
      markAllRead: "全部已讀",
      unavailable: "完成來源不可用",
      rebuilt: "完成來源不連續，已重新建立基準",
      unread: "完成後尚未閱讀",
      saveFailed: "完成紀錄無法儲存",
      partial: "部分完成來源不可用或超過上限",
      profilePartial: "部分設定檔完成來源不可用",
    },
    errors: {
      responseFormat: "回應格式不支援",
      completionEventFormat: "完成快照事件格式不支援",
      completionSourceFormat: "完成快照來源格式不支援",
      completionSnapshotFormat: "完成快照格式不支援",
      completionDataFormat: "完成快照資料格式不支援",
      projectFormat: "專案回應格式不支援",
      projectNoPath: "專案沒有可用的資料夾路徑",
      sessionFormat: "工作階段回應格式不支援",
      missingProjectId: "建立回應缺少專案 ID，結果未知",
      rootChangedDialog: "後端根目錄已變更，請重新開啟對話框",
      rootChangedBrowser: "後端根目錄已變更，請重新開啟瀏覽器",
      routeNotUnique: "找不到唯一的設定檔路由",
      unknown: "未知錯誤",
      projectUiUnsupported: "此版本缺少建立專案所需的公開路由或介面元件",
      statusFormat: "狀態來源格式不支援",
      emptyGeneration: "生成回應沒有內容",
      backendUnavailable: "目前連線的後端不可用",
      folderFormat: "資料夾回應格式不支援",
      routeFormat: "路由清單格式不支援",
      connectionChanged: "連線已變更",
      routeLoadFailure: error => `設定檔路由無法載入：${error}`,
      timeout: label => `${label}逾時`,
    },
    activity: {
      childDisclaimer: "子代理排隊／近期活動，非執行證明。",
      observed: count => `已觀察到 ${count} 個執行中的 turn；僅涵蓋可驗證的 native active-turn lease，可能有遺漏，並非全部工作。`,
    },
    folder: {
      unknownShort: "建立結果未知，請先核對資料夾",
      unknownRetry: "建立結果未知，請先核對；不可重試。",
      create: "建立資料夾",
      new: "新增資料夾",
      description: "瀏覽目前 gateway 後端可存取的資料夾；不是此裝置的本機檔案系統。",
      browse: "瀏覽資料夾",
      backendUnavailable: "目前連線的資料夾後端不可用；請重新開啟並確認連線。",
      invalidName: "請輸入有效的資料夾名稱",
      name: "資料夾名稱",
      hierarchy: "資料夾階層",
      loadingRoot: "載入根目錄…",
      selectCurrent: "選取目前資料夾",
      choose: "選擇資料夾",
      loadFailure: error => `資料夾無法載入：${error}`,
      unknownFailure: error => `建立結果未知，請先核對資料夾；不可自動重試。 ${error}`,
      remove: path => `移除 ${path}`,
    },
    session: {
      heading: "工作階段",
      markAllRead: "全部標示為已讀",
      openLatest: "開啟最近",
      loadingLatest: "載入最近...",
      noRecentSessions: "查無最近",
      quickCreate: "快速新增",
      limit: "最多顯示已取得的 200 筆",
      untitled: "未命名",
      findingRoute: "正在尋找設定檔路由…",
      empty: "沒有工作階段",
      loading: "載入工作階段…",
      retryOpen: "重試開啟",
      createUnconfirmed: "無法確認會話是否已建立。請查看此角色的會話清單；若找到該會話，請直接開啟。重新載入 SessionCrew 前，此角色暫停快速建立及從專案啟動會話。",
      showMore: "顯示更多工作階段",
      openFailure: error => `開啟失敗：${error}，請再試一次`,
      loadFailure: error => `工作階段無法載入：${error}`,
      refreshFailure: error => `工作階段無法更新，目前顯示上次的清單：${error}`,
      createdOpenFailure: (id, error) => `已建立 ${id}，開啟失敗；重試只會開啟：${error}`,
      newInProject: project => `在 ${project} 新增對話`,
      labels: { in_progress: "進行中", needs_reply: "待回覆", done: "已完成" },
      addLabel: "對話標籤",
      currentLabel: label => `標籤：${label}`,
      showLabel: (label, count) => `只顯示「${label}」（${count}）`,
      menu: title => `「${title}」的工作階段操作`,
      rename: "重新命名", pin: "釘選", unpin: "取消釘選", markUnread: "標記為未讀", markRead: "標記為已讀", copyId: "複製 ID", branch: "分支", delete: "刪除",
      pinned: "已釘選", unread: "未讀",
      renameTitle: "重新命名工作階段", name: "工作階段名稱",
      deleteTitle: "刪除工作階段？",
      deleteTarget: title => `這將永久刪除「${title}」，且無法復原。`,
      deleting: "正在刪除…", deleted: "工作階段已刪除",
      actionTarget: (title, owner) => `工作階段「${title}」・設定檔 ${owner}`,
      labelFailure: error => `標籤無法儲存：${error}`,
      unreadFailure: error => `已讀狀態無法儲存：${error}`,
      renameFailure: error => `工作階段無法重新命名：${error}`,
      pinFailure: error => `釘選無法變更：${error}`,
      branchFailure: error => `工作階段無法分支：${error}`,
      branchUnknown: error => `分支可能已經建立，但沒有收到回覆。清單已重新整理，請先查看再決定是否重試。${error}`,
      deleteFailure: error => `工作階段無法刪除：${error}`,
      deleteBusy: () => "這個工作階段仍在執行或有排隊中的工作，請先停止再刪除。",
      deleteUnknown: error => `工作階段可能已經刪除，但沒有收到回覆。清單已重新整理，請先查看再決定是否重試。${error}`,
      copyFailure: error => `無法複製工作階段 ID：${error}`,
    },
  },
}
let pluginI18n=null
const english=(key,...args)=>{const value=key.split('.').reduce((part,name)=>part?.[name],messages.en);return typeof value==='function'?value(...args):typeof value==='string'?value:key}
const tr=(key,...args)=>pluginI18n?.t?.(key,...args)??english(key,...args)
// Keep plugin error keys separate from external error text, including across locale changes.
class LocalizedError extends Error {constructor(key){super(english(key));this.localizationKey=key}}
class LocalizedTimeoutError extends Error {constructor(label){super(english('errors.timeout',english(label)));this.label=label}}
const errorMessage=(e,t=tr)=>e instanceof LocalizedError?t(e.localizationKey):e instanceof LocalizedTimeoutError?t('errors.timeout',english(e.label)!==e.label?t(e.label):e.label):(e?.message||'')
const localizeError=value=>typeof value?.message==='function'?value.message():value
// Render with the hook's translator, not ctx.i18n.t: the SDK updates the latter
// in an effect after React has rendered the newly selected locale.
const TranslationContext=createContext(null)
function LocalizedRoot({children}){const hook=typeof sdk.usePluginI18n==='function'?sdk.usePluginI18n('sessioncrew'):null,t=pluginI18n&&hook?hook:english;return jsx(TranslationContext.Provider,{value:t,children})}
function useTranslator(){const current=useContext(TranslationContext)||tr,ref=useRef(current);ref.current=current;return useCallback((...args)=>ref.current(...args),[])}
const s={rail:{height:'100%',width:50,overflowY:'auto',display:'flex',flexDirection:'column',alignItems:'center',gap:10,paddingTop:18},hit:{width:45,height:37,padding:0,border:0,background:'transparent',cursor:'pointer',color:'var(--ui-text-primary)'},avatar:{width:34,height:34,borderRadius:'22%',border:'2px solid var(--ui-stroke-secondary)',objectFit:'cover',display:'grid',placeItems:'center'},bubble:{zIndex:50,width:310,maxWidth:'calc(100vw - 24px)',display:'flex',flexDirection:'column',padding:16,borderRadius:12,border:'1px solid var(--ui-stroke-secondary)',background:'var(--ui-bg-elevated)',color:'var(--ui-text-primary)'},quote:{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',color:'var(--ui-text-secondary)',fontSize:11,lineHeight:'14px'},sessions:{overflowY:'auto',minHeight:35,flex:'1 1 auto',color:'var(--ui-text-secondary)'},footer:{display:'flex',justifyContent:'space-between',gap:8,marginTop:8,flexShrink:0},button:{color:'var(--ui-text-secondary)',background:'transparent',border:'1px solid var(--ui-stroke-secondary)',borderRadius:6,padding:'6px 8px'}}
function displayName(p){
 const trim=v=>typeof v==='string'?v.trim():''
 const title=trim(p?.ui_meta?.['hermes-bots']?.title)||trim(p?.title)||trim(p?.bot_title)
 if(title) return title
 const display=trim(p?.display_name)
 if(display) return display
 const name=trim(p?.name)
 if(name.toLowerCase()==='default') return 'Hermes'
 return name.replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
}
// CJK names put the family name first, so relatives would all share its character; use the given name after the space.
const cjk=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
function nameInitial(name){
 const word=cjk.test(name)?name.trim().split(/\s+/).at(-1):name
 return [...word][0]?.toUpperCase()??''
}
const DEADLINE=30000
function bounded(task,label){
 let timer
 return Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new LocalizedTimeoutError(label)),DEADLINE)})]).finally(()=>clearTimeout(timer))
}
function assertOwnerConnection(owner){
 if(!owner?.route||owner.route.connectionId!==owner.connectionId||host.state.connectionId.get()!==owner.connectionId)throw new LocalizedError('errors.connectionChanged')
}
async function requestOwner(owner,method,params,spawnPriority='background',beforeDispatch){
 return bounded(()=>{assertOwnerConnection(owner);beforeDispatch?.();return host.requestProfile(owner.route,method,params,DEADLINE,{spawnPriority})},method)
}
async function recentData(owner,spawnPriority='background',botChat=false){
 const connection=host.state.connectionId.get(),profile=host.state.gatewayProfile.get(),activation=sdk.gatewayActivationEpoch?.();let changed=false
 const dispose=[host.state.connectionId,host.state.gatewayProfile].map(atom=>typeof atom.subscribe==='function'?atom.subscribe(()=>{if(host.state.connectionId.get()!==connection||host.state.gatewayProfile.get()!==profile)changed=true}):null)
 const sameScope=()=>!changed&&host.state.connectionId.get()===connection&&host.state.gatewayProfile.get()===profile&&sdk.gatewayActivationEpoch?.()===activation
 const ownerKey=JSON.stringify(ownerRouteKey(owner)),revision=recentRevisions.get(ownerKey)
 try{const data=await recentDataScoped(owner,spawnPriority,sameScope,botChat);if(recentRevisions.get(ownerKey)===revision)recentLast.set(recentLastKey(owner,botChat),{data,updatedAt:Date.now()});return data}finally{for(const off of dispose)if(typeof off==='function')off()}
}
const BOT_CHAT_TITLE='Bot Chat'
const recentTime=row=>[row.last_active_at,row.last_active,row.updated_at,row.started_at].find(t=>Number.isFinite(t)&&t>0)??null
// The host's persisted read is the native sidebar's own source. The gateway's session.list feeds are not: they
// drop an open session that has left the gateway's memory, as one last used in the iOS app does. The host reads
// at most 500 rows, newest created first, before these internal kinds are dropped here.
const internalSources=new Set(['a2a','acp','api_server','kanban','oneshot','push','subagent','tool','webhook']),RECENT_LIMIT=500
async function persistedSessions(owner){
 const data=await bounded(()=>{assertOwnerConnection(owner);return host.listPersistedSessions(owner.route,{profile:owner.route.targetProfile,limit:RECENT_LIMIT})},'listPersistedSessions')
 // A profile whose store could not be read answers with an empty list and an error.
 if(data?.errors?.length)throw Error(data.errors[0]?.error||english('errors.sessionFormat'))
 if(!Array.isArray(data?.sessions))throw new LocalizedError('errors.sessionFormat')
 return data.sessions.filter(x=>typeof x?.id==='string'&&x.id&&!x.hidden&&!x.archived&&!internalSources.has(x.source)&&(x.message_count!==0||x._voice_chat))
}
async function recentDataScoped(owner,spawnPriority,sameScope,botChat){
 const requireScope=()=>{if(!sameScope())throw new LocalizedError('errors.connectionChanged')}
 requireScope()
 // Canonical Bot Chat is hidden from every list; the public exact-title lookup returns only it (never
 // group-chat rows) and resolves its compression lineage to the live tip. Its failure means no row.
 const [sessions,titled]=await Promise.all([
  persistedSessions(owner),
  botChat?requestOwner(owner,'session.list',{title:BOT_CHAT_TITLE},spawnPriority,requireScope).catch(()=>null):null
 ])
 requireScope()
 const rows=new Map()
 const add=(id,x,more)=>rows.set(id,{id,title:typeof x.title==='string'?x.title:'',source:typeof x.source==='string'&&x.source?x.source:null,...more,...(x.pinned===true?{pinned:true}:{}),last_activity_at:recentTime(x)})
 // A compressed conversation is listed as its newest segment; its root is the id that stays.
 for(const x of sessions){const id=x._lineage_root_id||x.id;if(!rows.has(id))add(id,x)}
 if(!titled?.error&&Array.isArray(titled?.sessions))for(const x of titled.sessions)if(x?.title===BOT_CHAT_TITLE&&typeof x.id==='string'&&x.id)add(typeof x.resolved_id==='string'&&x.resolved_id?x.resolved_id:x.id,x,{botChat:true})
 // Untimed rows retain their relative native order; unread is independent.
 return {rows:[...rows.values()].sort((a,b)=>(b.last_activity_at??0)-(a.last_activity_at??0))}
}
async function projectData(owner,spawnPriority='background',beforeDispatch){
 const tree=await requestOwner(owner,'projects.tree',{session_limit:2000,preview_limit:1,...(storedProjectRoute(owner)?{profile:owner.route.targetProfile}:{})},spawnPriority,beforeDispatch)
 if(tree?.error || !Array.isArray(tree?.projects)) throw new LocalizedError('errors.projectFormat')
 const projects=new Map()
 for(const p of tree.projects){const label=p.isNoProject?{fallback:'project.home'}:typeof p.label==='string'&&p.label.trim()?p.label:{fallback:'project.uncategorized'};for(const id of p.sessionIds||[]) if(typeof id==='string'&&!projects.has(id)) projects.set(id,label);for(const repo of p.repos||[]) for(const group of repo.groups||[]) for(const row of group.sessions||[]) if(typeof row.id==='string'&&!projects.has(row.id)) projects.set(row.id,label)}
 return {labels:Object.fromEntries(projects),choices:tree.projects.filter(p=>!p.isNoProject&&(!p.isAuto||(Array.isArray(p.sessionIds)&&p.sessionIds.some(id=>typeof id==='string'&&id)))).map(p=>{const path=typeof p.path==='string'&&p.path.trim()?p.path.trim():(p.repos||[]).find(r=>typeof r.path==='string'&&r.path.trim())?.path?.trim()||'';return {id:p.id,label:p.label||p.id||{fallback:'project.untitled'},path,copyPath:typeof p.path==='string'?p.path:'',icon:typeof p.icon==='string'&&p.icon.trim()?p.icon.trim():'',color:typeof p.color==='string'?p.color:'',isAuto:!!p.isAuto,stored:p.isAuto===false&&p.isNoProject===false}})}
}
function routeFor(name,connectionId,routes){
 if(!Array.isArray(routes)) throw new LocalizedError('errors.routeFormat')
 const valid=routes.filter(r=>r && typeof r.connectionId==='string'&&r.connectionId.trim()&&typeof r.profile==='string'&&r.profile.trim()&&typeof r.targetProfile==='string'&&r.targetProfile.trim()&&['local','remote'].includes(r.mode))
 const matches=valid.filter(r=>r.connectionId===connectionId&&r.profile===name)
 if(matches.length!==1) throw new LocalizedError('errors.routeNotUnique')
 return matches[0]
}
const launchOwnerKey=({connectionId,name,route})=>JSON.stringify([route?.connectionId??connectionId,name])
const launchDestination=({connectionId,route})=>JSON.stringify([connectionId,route.connectionId,route.profile,route.targetProfile])
async function openOwned(owner,id){
 assertOwnerConnection(owner)
 return host.openSession(id,{route:owner.route,intent:'in-place'})
}
const sessionFences=new Map(),sessionQueues=new Map()
const sessionWriteKey=(owner,id)=>JSON.stringify([owner.connectionId,owner.route.targetProfile,id])
// A closed session's revision cannot be read. A fence refusal names the current one and wrote nothing,
// so that refusal alone allows one resend. The explicit profile keeps the write off the launch profile,
// which a shared socket would otherwise use for a session it has not attached.
async function sendSessionMutation(owner,id,operation,payload){
 const key=sessionWriteKey(owner,id)
 const send=async()=>{
  const {revision,generation}=sessionFences.get(key)||{revision:0,generation:0}
  const result=await requestOwner(owner,'session.mutate',{session_id:id,request_id:sdk.randomUuid(),expected_revision:revision,...(['branch','delete'].includes(operation)?{expected_generation:generation}:{}),operation,payload,profile:owner.route.targetProfile},'foreground')
  if(result?.error)throw result.error
  if(sequence(result?.revision))sessionFences.set(key,{revision:result.revision,generation:sequence(result.execution_generation)?result.execution_generation:generation})
  return result
 }
 try{return await send()}
 catch(error){
  const {reason,revision,execution_generation:generation}=error?.data||{}
  if(!['revision_conflict','stale_generation'].includes(reason)||!sequence(revision)||!sequence(generation))throw error
  sessionFences.set(key,{revision,generation})
  return send()
 }
}
function mutateSession(owner,id,operation,payload){
 const key=sessionWriteKey(owner,id),job=(sessionQueues.get(key)||Promise.resolve()).catch(()=>{}).then(()=>sendSessionMutation(owner,id,operation,payload))
 sessionQueues.set(key,job)
 job.catch(()=>{}).finally(()=>{if(sessionQueues.get(key)===job)sessionQueues.delete(key)})
 return job
}
// A plugin-owned overlay remains visible even when macOS hides native scrollbars.
const scrollCueWidth=6,scrollCueRight=1
const recentScrollViewport={height:'calc(100% + 2px)',width:'calc(100% + 2px)',marginTop:-2,marginLeft:-2,paddingTop:2,paddingLeft:2}
function ScrollWithCue({kind,style,children,revision,onBottomChange}){
 const project=kind==='project',wrapper=useRef(null),list=useRef(null),drag=useRef(null),[metrics,setMetrics]=useState(null)
 const measure=useCallback(()=>{
  const el=list.current,track=wrapper.current?.clientHeight
  if(!el)return
  const {clientHeight,scrollHeight,scrollTop}=el,range=scrollHeight-clientHeight
  onBottomChange?.(!!track&&clientHeight>0&&range>0&&range-scrollTop<=1)
  if(!track||!clientHeight||range<=0){setMetrics(null);return}
  const height=Math.min(track,Math.max(18,track*clientHeight/scrollHeight)),travel=track-height,top=scrollTop/range*travel
  setMetrics(previous=>previous?.height===height&&previous.top===top&&previous.travel===travel&&previous.range===range?previous:{height,top,travel,range})
 },[onBottomChange])
 React.useLayoutEffect(measure,[measure,revision])
 useEffect(()=>{if(typeof ResizeObserver==='undefined')return;const observer=new ResizeObserver(measure);observer.observe(list.current);observer.observe(wrapper.current);return()=>observer.disconnect()},[measure])
 const start=e=>{
  if(e.button!==0||!e.isPrimary)return
  e.preventDefault()
  drag.current={pointer:e.pointerId,y:e.clientY,top:list.current.scrollTop}
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 const move=e=>{const active=drag.current;if(active?.pointer===e.pointerId&&metrics.travel>0)list.current.scrollTop=active.top+(e.clientY-active.y)*metrics.range/metrics.travel}
 const end=e=>{if(drag.current?.pointer===e.pointerId)drag.current=null}
 const wheel=e=>{const el=list.current;if(!e.ctrlKey&&wrapper.current.contains(e.target)&&!el.contains(e.target))el.scrollTop+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1)}
 return jsxs('div',{ref:wrapper,onWheel:wheel,style:{...style,overflow:'visible',position:'relative',...(project?{display:'flex',flexDirection:'column'}:{})},children:[
  jsx('div',{[`data-${kind}-list`]:true,ref:list,onScroll:measure,style:{...(project?{minHeight:0,flex:'1 1 auto',marginRight:metrics?scrollCueWidth+scrollCueRight+1:0,transition:'none'}:recentScrollViewport),boxSizing:'border-box',overflowY:'auto',scrollbarWidth:'none'},children}),
  metrics?jsx('div',{[`data-${kind}-scroll-cue`]:true,'aria-hidden':true,style:{position:'absolute',right:scrollCueRight,top:0,bottom:0,width:scrollCueWidth,borderRadius:scrollCueWidth/2,background:'var(--ui-stroke-secondary, #888)',opacity:.8,pointerEvents:'none'},children:jsx('div',{
   [`data-${kind}-scroll-thumb`]:true,onPointerDown:start,onPointerMove:move,onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end,
   style:{position:'absolute',top:metrics.top,height:metrics.height,width:'100%',borderRadius:scrollCueWidth/2,background:'var(--ui-text-secondary, #555)',cursor:'grab',touchAction:'none',pointerEvents:'auto'}
  })}):null,
  jsx('style',{children:`[data-${kind}-list]::-webkit-scrollbar{display:none}`})
 ]})
}
function RecentScroll(props){return jsx(ScrollWithCue,{...props,kind:'recent'})}
// Adapted from Hermes Desktop styles.css, commit 2bd378e; see HERMES-ARC-LICENSE.
const rowArcCss=`[data-label-filters]::-webkit-scrollbar{display:none}[data-session-waiting]{width:14px;text-align:center;transform:scale(.75);transform-origin:top left}@keyframes sessioncrew-arc{to{transform:translate(-50%,-50%)}}[data-session-arc]{position:absolute;inset:0;overflow:hidden;border-radius:7px;padding:.078125rem;pointer-events:none;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}[data-session-arc]::before{content:'';position:absolute;top:0;left:0;width:240%;height:240%;background:repeating-linear-gradient(160deg,transparent 0%,transparent 18.75%,var(--dt-foreground,var(--ui-text-primary)) 25%,color-mix(in srgb,var(--dt-foreground,var(--ui-text-primary)) 45%,transparent) 31.25%,transparent 43.75%,transparent 50%);will-change:transform;animation:sessioncrew-arc 2.23s linear infinite}@media(prefers-reduced-motion:reduce){[data-session-arc]::before{animation:none}}`
// One generation per host scope, shared by all observers and retained across
// unmounts so an A→B→A transition cannot revive an in-flight A response.
const activityScope={generation:0,listeners:new Set(),initialized:false}
function initActivityScope(){
 if(activityScope.initialized)return;activityScope.initialized=true
 for(const atom of [host.state.gateway,host.state.connectionId,host.state.gatewayProfile]){let last=atom?.get?.();atom?.subscribe?.(()=>{const next=atom.get();if(next===last)return;last=next;activityScope.generation++;for(const fn of activityScope.listeners)fn()})}
}
const subscribeActivityScope=fn=>(activityScope.listeners.add(fn),()=>activityScope.listeners.delete(fn))
const getActivityGeneration=()=>activityScope.generation
const matchesGatewayScope=(connection,profile,epoch,generation)=>activityScope.generation===generation&&host.state.connectionId.get()===connection&&host.state.gatewayProfile.get()===profile&&(sdk.gatewayActivationEpoch?.()??null)===epoch
function useActivityScope(){
 initActivityScope();const generation=useSyncExternalStore(subscribeActivityScope,getActivityGeneration,getActivityGeneration)
 const epoch=typeof sdk.useGatewayActivationEpoch==='function'?sdk.useGatewayActivationEpoch():null
 return {generation,epoch,gateway:host.state.gateway?.get?.()??null,connection:host.state.connectionId?.get?.()??null,profile:host.state.gatewayProfile.get()}
}
function useRowActivity(owner,rows){
 const rest=useContext(DialogRestContext),{activity}=useProfileInputWaiting(owner,rest,false),states=activity?.states||{}
 return Object.fromEntries((rows||[]).filter(r=>Object.hasOwn(states,r.id)).map(r=>[r.id,states[r.id]]))
}
const ACTIVITY_TTL=20000
const PUSH_EVIDENCE_TTL=45000
const StatusPushContext=createContext(false)
const activityExpiry=data=>(data?.started??0)+(data?.ttl??ACTIVITY_TTL)

function useStatusPush(subscribe,{connection,profile,epoch,generation,gateway}){
 const client=typeof sdk.useQueryClient==='function'?sdk.useQueryClient():null
 const [available,setAvailable]=useState(false)
 useEffect(()=>{
  if(!client){setAvailable(false);return}
  let off, timer, live=true
  const ownerScope=JSON.stringify([generation,connection,profile,epoch])
  const refresh=()=>{
   if(!live||gateway!=='open'||!matchesGatewayScope(connection,profile,epoch,generation))return
   void client.invalidateQueries({predicate:({queryKey:k})=>{
    if(k[0]!=='sessioncrew')return false
    if(k[1]==='profile-input-waiting'){
     try{return JSON.parse(k[2])[0]===ownerScope}catch{return false}
    }
    return (k[1]==='status'||k[1]==='completion-snapshot')&&k[2]===connection&&k[3]===profile&&k[4]===epoch&&k[k[1]==='status'?5:6]===generation
   }})
  }
  try{
   off=subscribe?.('plugin.sessioncrew.status.changed',event=>{
    if(!live||timer!==undefined||event?.connectionId!=null&&event.connectionId!==connection)return
    timer=setTimeout(()=>{timer=undefined;refresh()},300)
   })
  }catch{/* The host does not expose a usable event subscription. */}
  const supported=typeof off==='function'
  setAvailable(supported)
  if(typeof window!=='undefined')window.addEventListener('focus',refresh)
  return()=>{
   live=false;clearTimeout(timer)
   if(typeof window!=='undefined')window.removeEventListener('focus',refresh)
   if(supported)off()
  }
 },[subscribe,client,connection,profile,epoch,generation,gateway])
 return available
}
class OwnerActivityConflict extends Error{}
const wireId=value=>typeof value==='string'&&value.length<=256&&value.trim()===value&&!!value&&!/[\x00-\x1f\x7f]/.test(value)
const sequence=value=>Number.isSafeInteger(value)&&value>=0
const missingActiveMethod=error=>error?.code!=null?error.code===-32601:/^(?:JSON-RPC -32601: )?Method not found(?:: session\.active_list)?$/i.test(error?.message||'')
const inventoryReads=new Map()
function scopedInventory(connection){
 const scope=JSON.stringify([connection,host.state.gatewayProfile.get(),sdk.gatewayActivationEpoch?.(),activityScope.generation])
 if(!inventoryReads.has(scope))inventoryReads.set(scope,bounded(()=>host.profileRoutes(connection),'common.routeLookup').finally(()=>inventoryReads.delete(scope)))
 return inventoryReads.get(scope)
}
function canonicalActivityRoute(owner,routes){
 const {route,connectionId}=owner
 const actual=routeFor(route.profile,connectionId,routes)
 return actual.targetProfile===route.targetProfile&&actual.mode===route.mode&&routes.filter(r=>r?.connectionId===connectionId).every(r=>{
  if(r.profile===route.targetProfile&&r.targetProfile!==route.targetProfile)return false
  return r.targetProfile!==route.targetProfile||r.mode===route.mode
 })
}
// Live and roster reads share the three-request budget across activations.
let activeOwnerPolls=0
const ownerPollQueue=[]
async function withOwnerPoll(task){
 if(activeOwnerPolls<3)activeOwnerPolls++
 else await new Promise(resolve=>ownerPollQueue.push(resolve))
 try{return await task()}finally{const next=ownerPollQueue.shift();if(next)next();else activeOwnerPolls--}
}
let methodScope,liveListFallback=new Set()
function parseLiveRows(reply,fallback){
 if(reply?.error||!Array.isArray(reply?.sessions)||fallback&&reply.scope!=='live')return {sessions:[],complete:false}
 const byId=new Map(),duplicates=new Set()
 let complete=reply.sessions.length<200&&!reply.next_cursor
 for(const r of reply.sessions.slice(0,200)){
  if(!wireId(r?.id)){complete=false;continue}
  if(byId.has(r.id)||duplicates.has(r.id)){complete=false;byId.delete(r.id);duplicates.add(r.id);continue}
  const valid=wireId(r.source)&&(fallback?typeof r.running==='boolean'&&(r.session_id===undefined||r.session_id===r.id):r.id===r.session_key&&['working','waiting','starting','idle'].includes(r.status))
  if(!valid||['oneshot','subagent'].includes(r.source)){complete=false;duplicates.add(r.id);continue}
  byId.set(r.id,{id:r.id,source:r.source,status:fallback?(r.running?'working':null):r.status})
 }
 return {sessions:[...byId.values()],complete}
}
function parseChildRoster(reply){
 if(reply?.error||!Array.isArray(reply?.sessions)||reply.sessions.length>200)return {parents:[],complete:false}
 const parents=new Map(),seen=new Set();let complete=true
 for(const r of reply.sessions){
  if(!wireId(r?.session_id)||seen.has(r.session_id)||!sequence(r.subagents)||!sequence(r.background)||!Array.isArray(r.tasks)||r.tasks.length!==r.subagents||r.tasks.length>200||r.tasks.some(t=>!wireId(t?.subagent_id)||!wireId(t.status))||new Set(r.tasks.map(t=>t.subagent_id)).size!==r.tasks.length){
   complete=false;if(wireId(r?.session_id)){seen.add(r.session_id);parents.delete(r.session_id)}continue
  }
  seen.add(r.session_id)
  const tasks=r.tasks.filter(t=>['queued','starting','pending','running'].includes(t.status))
  if(tasks.length!==r.tasks.length)complete=false
  if(tasks.length)parents.set(r.session_id,tasks.map(t=>({id:t.subagent_id,kind:t.status==='running'?'recent':'queued',leased:t.status==='running'})))
 }
 return {parents:[...parents],complete}
}
const freshActivity=(data,now)=>now>=data?.started&&now<activityExpiry(data)?data:null
const usableActivity=(query,now)=>query.isError?null:freshActivity(query.data,now)
async function readOwnerEvidence(owner,scope,sameScope,signal,ttl,readRoster=false){
 owner={connectionId:owner.connectionId,name:owner.name,route:{...owner.route}}
 return withOwnerPoll(async()=>{
  const check=()=>{if(signal?.aborted||!sameScope())throw Error('activity scope changed')}
  check()
  if(typeof document!=='undefined'&&document.hidden)throw Error('activity polling paused')
  const started=Date.now(),route=owner.route
  // On a shared primary the v1.0.4 SDK itself passes route.profile on the
  // wire. A descriptor-only alias cannot attest that backend authority.
  if(route.profile!==route.targetProfile)throw new OwnerActivityConflict('unproven activity alias')
  const confirm=async()=>{check();if(!canonicalActivityRoute(owner,await scopedInventory(owner.connectionId)))throw new OwnerActivityConflict('activity route changed');check()}
  await confirm()
  if(methodScope!==scope){methodScope=scope;liveListFallback=new Set()}
  const methods=liveListFallback,routeKey=JSON.stringify(ownerRouteKey(owner))
  const live=async()=>{
   if(!methods.has(routeKey)){
    try{
     const result=await requestOwner(owner,'session.active_list',{},'background',check)
     if(result?.error)throw result.error
     return {...parseLiveRows(result,false),canonical:true}
    }catch(error){if(!missingActiveMethod(error))throw error;await confirm();methods.add(routeKey)}
   }
   const result=await requestOwner(owner,'session.list',{scope:'live',limit:200,include_hidden:true,picker:false},'background',check)
   return {...parseLiveRows(result,true),canonical:false}
  }
  const result=readRoster?parseChildRoster(await requestOwner(owner,'subagent.roster',{profile:route.targetProfile},'background',check)):await live()
  await confirm()
  if(Date.now()-started>=ttl)throw Error('activity expired')
  return {...result,started,ttl,observedAt:Date.now()}
 })
}
function useProfileInputWaiting(owner,rest,poll=true,v3=false){
 const push=useContext(StatusPushContext),ttl=push?PUSH_EVIDENCE_TTL:ACTIVITY_TTL
 const polling={staleTime:push?30000:10000,refetchOnMount:poll,refetchOnWindowFocus:poll?'always':false,refetchOnReconnect:poll?'always':false,refetchInterval:poll?(push?30000:10000):false}
 const {generation,epoch,gateway,connection,profile}=useActivityScope(),route=owner?.route,scope=JSON.stringify([generation,connection,profile,epoch]),key=JSON.stringify([scope,owner?.name,route,v3?3:1])
 const supported=!!owner&&(v3||!!rest)&&gateway==='open'&&connection===owner.connectionId&&typeof route==='object'&&route?.connectionId===connection&&route.profile===owner.name&&(v3||route.targetProfile===owner.name)
 const q=useQuery({queryKey:['sessioncrew','profile-input-waiting',key],enabled:supported,retry:false,...polling,queryFn:async({signal}={})=>{
  const started=Date.now(),sameScope=()=>host.state.gateway?.get?.()==='open'&&matchesGatewayScope(connection,profile,epoch,generation)
  if(v3)return readOwnerEvidence(owner,scope,sameScope,signal,ttl)
  // Old /status backend: retain Phase 1's separate row-ownership check.
  const [active,roster]=await Promise.all([requestOwner(owner,'session.active_list',{profile:owner.name}),requestOwner(owner,'subagent.roster',{profile:owner.name}).catch(()=>null)]);if(!sameScope()||!Array.isArray(active?.sessions)||active.sessions.length>200)throw Error('activity unavailable')
  const ids=[],seen=new Set();for(const r of active.sessions){if(!r||typeof r.session_key!=='string'||!r.session_key||r.session_key.length>256||r.id!==r.session_key||typeof r.source!=='string'||!r.source||!['working','waiting','starting','idle'].includes(r.status)||seen.has(r.session_key))throw Error('invalid activity');seen.add(r.session_key);ids.push(r.session_key)}
  const ownership=ids.length?await rest('/row-owners',{method:'POST',body:{ids},timeoutMs:10000}):null
  if(!sameScope()||Date.now()-started>=ttl||ids.length&&(!ownership?.owners||!ownership?.sources))throw Error('ownership unavailable')
  for(const r of active.sessions)if(!Object.hasOwn(ownership.owners,r.id)||ownership.owners[r.id]!==owner.name||!Object.hasOwn(ownership.sources,r.id)||ownership.sources[r.id]!==r.source)throw new OwnerActivityConflict('ownership mismatch')
  const eligible=new Set(active.sessions.filter(r=>['idle','starting','working'].includes(r.status)).map(r=>r.id)),background=[]
  let rosterKnown=Array.isArray(roster?.sessions),unmatchedBackground=false
  if(rosterKnown)for(const r of roster.sessions){
   if(!r||typeof r.session_id!=='string'||!r.session_id||!Number.isSafeInteger(r.background)||r.background<0||!Number.isSafeInteger(r.subagents)||r.subagents<0)rosterKnown=false
   if((Number.isFinite(r?.background)&&r.background>0)||(Number.isFinite(r?.subagents)&&r.subagents>0)){
    if(eligible.has(r.session_id))background.push(r.session_id)
    else unmatchedBackground=true // May block timing, never drives another profile's indicators.
   }
  }
  const uniqueBackground=[...new Set(background)].sort(),backgroundSet=new Set(uniqueBackground),states=Object.fromEntries(active.sessions.map(r=>[r.id,backgroundSet.has(r.id)?'background':r.status]))
  const inputWait=active.sessions.filter(r=>r.status==='waiting').map(r=>JSON.stringify([r.id,r.source])).sort()
  return {states,waiting:inputWait.length>0,inputWaitKey:JSON.stringify(inputWait),working:active.sessions.some(r=>r.status==='working'||r.status==='starting'),background:uniqueBackground,started,ttl,observedAt:Date.now(),sessions:active.sessions,rosterKnown,unmatchedBackground}
 }})
 const children=useQuery({queryKey:['sessioncrew','profile-input-waiting',key,'roster'],enabled:supported&&v3,retry:false,...polling,queryFn:({signal}={})=>readOwnerEvidence(owner,scope,()=>host.state.gateway?.get?.()==='open'&&matchesGatewayScope(connection,profile,epoch,generation),signal,ttl,true)})
 const [,tick]=useState(0);useEffect(()=>{
  const timers=[q.data,children.data].filter(data=>Number.isFinite(data?.started)).map(data=>setTimeout(()=>tick(n=>n+1),Math.max(0,activityExpiry(data)-Date.now())))
  return()=>timers.forEach(clearTimeout)
 },[q.data,children.data])
 useEffect(()=>{if(!poll||!supported||typeof host.onEvent!=='function')return;return host.onEvent('gateway.ready',event=>{
  if(v3&&(typeof document!=='undefined'&&document.hidden||event?.connectionId!==connection||![profile,route.profile].includes(event?.profile)))return
  void q.refetch({cancelRefetch:false});if(v3)void children.refetch({cancelRefetch:false})
 })},[poll,supported,key])
 const now=Date.now(),live=supported?usableActivity(q,now):null,roster=supported&&v3?usableActivity(children,now):null
 const evidence=React.useMemo(()=>live||roster?{live,roster}:null,[live,roster])
 return {activity:v3?evidence:live,conflict:supported&&q.isError&&q.error instanceof OwnerActivityConflict}
}
// Absence is not completion: retain the known executing cohort across partial
// lists, and require explicit idle for every member with the same source.
function observeIdle(previous,activity,allowed){
 const executing=new Map(),since=null
 if(!allowed||!activity||activity.waiting)return {executing,since,activity}
 if(previous?.activity===activity)return previous
 const fresh=previous?.activity&&activity.started>=previous.activity.started&&activity.observedAt<activityExpiry(previous.activity)
 const history=fresh?previous:null,sessions=activity.sessions||[]
 const byId=new Map(sessions.map(r=>[r.id,r]))
 if(!activity.rosterKnown||[...(history?.executing||[])].some(([id,source])=>byId.has(id)&&byId.get(id).source!==source))return {executing,since,activity}
 const busy=activity.working||activity.background.length>0||activity.unmatchedBackground
 const cohort=busy&&history?.since?executing:new Map(history?.executing)
 if(busy){
  for(const r of sessions)if(r.status==='working')cohort.set(r.id,r.source)
  if(cohort.size)for(const r of sessions)if(r.status==='starting'||activity.states[r.id]==='background')cohort.set(r.id,r.source)
  return {executing:cohort,since,activity}
 }
 const allIdle=cohort.size>0&&[...cohort.keys()].every(id=>byId.get(id)?.status==='idle')
 return {executing:history?.since&&!allIdle?executing:cohort,since:allIdle?(history?.since??activity.observedAt/1000):null,activity}
}
const elapsedMinutes=(clock,since)=>Math.max(0,Math.floor((clock-since*1000)/60000))
function ProfileAvatar({owner,ownerName,rest,attentionKey,idleAllowed,onActivity,clock,status,unreadSince,elapsedHint,projection,protocol,skipOwnerReads,...props}){
 const tr=useTranslator(),v3=protocol===3,{activity,conflict}=useProfileInputWaiting(protocol&&!skipOwnerReads?owner:null,rest,true,v3),waiting=v3?projection.waiting:activity?.waiting===true,label=waiting?tr('sessionActivity.waiting'):'',history=useRef(null)
 const previous=history.current?.key===attentionKey?history.current:null
 const continuedWait=!v3&&waiting&&previous?.activity?.waiting&&previous.activity.inputWaitKey===activity.inputWaitKey&&activity.started>=previous.activity.started&&activity.observedAt<activityExpiry(previous.activity)
 const waitingSince=v3?projection.waitingSince:waiting?(continuedWait?previous.waitingSince:activity.observedAt/1000):null
 useEffect(()=>()=>onActivity(ownerName,attentionKey,undefined,null),[ownerName,attentionKey,onActivity])
 useEffect(()=>{if(v3){onActivity(ownerName,attentionKey,activity,null,conflict);return}const next=observeIdle(history.current?.key===attentionKey?history.current:null,activity,idleAllowed);history.current={...next,key:attentionKey,waitingSince};onActivity(ownerName,attentionKey,activity,next.since,conflict)},[ownerName,attentionKey,onActivity,activity,idleAllowed,conflict,v3,v3?null:waitingSince])
 const busy=v3?projection.working:activity&&(activity.working||activity.background.length>0)
 const allowed=props.developerMode&&!busy&&status!=='offline'&&status!=='working'
 const idle=allowed&&!waiting?props.idleMinutes:null
 const attentionSince=allowed&&!activity?.unmatchedBackground?(waiting?waitingSince:!conflict&&idle===null?unreadSince:null):null
 const hint=attentionSince?(waiting?'inputWaitElapsed':'unreadCompletionElapsed'):idle!==null?elapsedHint:null
 return jsx(AvatarLayers,{...props,waiting,idleMinutes:idle,attentionMinutes:attentionSince?elapsedMinutes(clock,attentionSince):null,triggerProps:{...props.triggerProps,'aria-label':[props.triggerProps['aria-label'],label].filter(Boolean).join(' · '),title:[props.triggerProps.title,hint?tr('status.'+hint):'',label|| (props.unread?tr(props.markedUnread?'session.unread':'completion.unread'):'')].filter(Boolean).join(' ')||undefined}})
}
// Explicit known messaging adapter sources; unknown/plugin sources stay visible.
const messagingPlatforms=[['Telegram',['telegram']],['Discord',['discord']],['WhatsApp',['whatsapp','whatsapp_cloud']],['Slack',['slack']],['Signal',['signal']],['Mattermost',['mattermost']],['Matrix',['matrix']],['Email',['email']],['SMS',['sms']],['DingTalk',['dingtalk']],['Feishu',['feishu']],['WeCom',['wecom','wecom_callback']],['Weixin',['weixin']],['BlueBubbles',['bluebubbles']],['QQ',['qqbot']],['Yuanbao',['yuanbao']],['LINE',['line']],['Google Chat',['google_chat']],['Teams',['teams']],['IRC',['irc']],['SimpleX',['simplex']]]
const messagingSources=new Set(messagingPlatforms.flatMap(([,sources])=>sources))
const isMessagingSource=source=>messagingSources.has(source)
const sourceVisible=(source,hidden)=>!isMessagingSource(source)||!hidden?.includes(source)
const recentSessionCounts=[3,5,10,15],defaultRecentSessionCount=5,recentRowHeight=52
// Match the per-project launch column in the stacked, scrollable layout without shifting when the cue appears.
const recentRowPadding=8,recentChevron={width:12,flexShrink:0,textAlign:'center'},recentActionSize=20
const recentRowPaddingRight=recentRowPadding+scrollCueWidth+scrollCueRight
const normalizeRecentSessionCount=count=>recentSessionCounts.includes(count)?count:defaultRecentSessionCount
const recentStaleTime=10000
const ownerRouteKey=owner=>{const route=owner?.route;return [owner?.connectionId,owner?.name,route?.connectionId,route?.profile,route?.targetProfile,route?.mode]}
// The trailing variant keeps the Bot Chat lookup out of the default query; off stays the historical key.
const recentQueryKey=(scope,owner,botChat=false)=>['sessioncrew','recent',...scope,...ownerRouteKey(owner),botChat?'bot-chat':0]
// Bot Chat rows come only from the canonical title lookup and follow showBotChat; group-chat rooms never list.
const recentRows=(data,settings)=>data?.rows.filter(row=>row.botChat===true?settings.showBotChat===true:(settings.showCron||row.source!=='cron')&&row.source!=='bot_room'&&sourceVisible(row.source,settings.hiddenMessagingSources))
// The host drops unobserved queries after five minutes and every activation starts new keys. Keep each
// owner's last verified list outside the query cache so a bubble reopens with rows while it refreshes.
const recentLast=new Map(),recentWarmAge=300000,recentWarmLimit=3
const recentLastKey=(owner,botChat)=>JSON.stringify([...ownerRouteKey(owner),botChat])
// A confirmed row change outdates every list request that started before it.
const recentRevisions=new Map()
const recentOwnerFilter=owner=>{const route=JSON.stringify(ownerRouteKey(owner));return {predicate:({queryKey:k})=>k[0]==='sessioncrew'&&k[1]==='recent'&&JSON.stringify(k.slice(6,-1))===route}}
// A null patch removes the row.
async function patchRecent(owner,id,patch){
 const key=JSON.stringify(ownerRouteKey(owner)),filter=recentOwnerFilter(owner),client=sdk.queryClient
 const change=data=>data&&{...data,rows:patch?data.rows.map(row=>row.id===id?{...row,...patch}:row):data.rows.filter(row=>row.id!==id)}
 recentRevisions.set(key,(recentRevisions.get(key)||0)+1)
 for(const botChat of [false,true]){const last=recentLastKey(owner,botChat),kept=recentLast.get(last);if(kept)recentLast.set(last,{...kept,data:change(kept.data)})}
 await client?.cancelQueries?.(filter)
 client?.setQueriesData?.(filter,change)
 void client?.invalidateQueries?.(filter)
}
const recentWarm=(owner,botChat)=>Date.now()-(recentLast.get(recentLastKey(owner,botChat))?.updatedAt??0)<recentWarmAge
// Kept rows start out expired: they are shown, but opening the latest one waits for this activation's list.
const recentQuery=(scope,owner,botChat)=>({queryKey:recentQueryKey(scope,owner,botChat),initialData:()=>recentLast.get(recentLastKey(owner,botChat))?.data,initialDataUpdatedAt:0,retry:false,staleTime:recentStaleTime})
// Project labels use activation-independent keys, so retaining the query itself is enough.
const projectRetention=86400000
const recentFresh=query=>query.status==='success'&&!query.isInvalidated&&Date.now()-query.dataUpdatedAt<recentStaleTime
const avatarContextCss=`
[data-avatar-context] > button {
 display:flex;align-items:center;gap:.5rem;width:100%;box-sizing:border-box;
 padding:.25rem .5rem;border:0;border-radius:var(--radius-md,.375rem);
 background:transparent;color:inherit;text-align:left;user-select:none;
 font-size:var(--text-xs,.75rem);line-height:var(--text-xs--line-height,1rem);
}
[data-avatar-context] > button:focus,
[data-avatar-context] > button:not([aria-disabled]):hover {
 background:var(--ui-bg-tertiary,var(--ui-control-active-background));color:var(--ui-text-primary);
 outline:2px solid transparent;outline-offset:2px;
}
[data-avatar-context] > button[aria-disabled] {opacity:.5;cursor:default}
[data-avatar-context] > button > i {flex:none;pointer-events:none}
[data-avatar-context] > [role="alert"] {display:block}
`
function Recent({owner,phase,retryRoutes,onOpened,completion,projection,protocol=1,settings={showCron:false,showBotChat:false,hiddenMessagingSources:[]},menu,marks=null,panel=null}){
 const tr=useTranslator(),[labelFilter,setLabelFilter]=useState(null)
 const {connection:activeConnection,profile:activeProfile,epoch:activation,generation}=useActivityScope()
 const baseCount=normalizeRecentSessionCount(settings.recentSessionCount)
 const [page,setPage]=useState({baseCount,extra:0}),[atBottom,setAtBottom]=useState(false),[projectGeneration,setProjectGeneration]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),rowLock=useRef(false),latestIntent=useRef(null),quickStarted=useRef(false)
 if(page.baseCount!==baseCount)setPage({baseCount,extra:0})
 const count=baseCount*3+(page.baseCount===baseCount?page.extra:0)
 const botChat=settings.showBotChat===true,key=ownerRouteKey(owner),listQuery=recentQuery([activeConnection,activeProfile,activation,generation],owner,botChat),{queryKey}=listQuery,intentKey=JSON.stringify(queryKey)
 const menuIsCurrent=menu?.isCurrent
 function liveMenuOwner(){
  if(!owner||!menuIsCurrent()||activation!==null&&typeof sdk.gatewayActivationEpoch==='function'&&sdk.gatewayActivationEpoch()!==activation)return null
  const target=menu.getLiveOwner(launchDestination(owner))
  return target?.route?.mode===owner.route?.mode?target:null
 }
 async function open(id){
  const target=menu?liveMenuOwner():owner
  const quickOpens=menu?.quickOpens
  if(rowLock.current||!target||quickOpens?.has(intentKey))return
  quickOpens?.add(intentKey)
  rowLock.current=true;setBusy(true);setError('')
  try{
  if(completion.version!==3){
    const watermark=completion.watermark(target,id,true)
    await openOwned(target,id)
    if(!menu||menuIsCurrent())await completion.ack(target,id,watermark,menu?menuIsCurrent:undefined)
   }else await openOwned(target,id)
   void marks?.clearUnread(target.route.targetProfile,id).catch(()=>{})
   if(!menu||menuIsCurrent())onOpened()
  }
  catch(e){if(!menu||menuIsCurrent())setError({message:()=>tr('session.openFailure',errorMessage(e,tr)||tr('errors.unknown'))})}
  finally{quickOpens?.delete(intentKey);rowLock.current=false;if(!menu||menuIsCurrent())setBusy(false)}
 }
 const queryState=()=>sdk.queryClient?.getQueryState?.(queryKey)
 // Consume the open/retry intent once; interval and focus callbacks stay background.
 const recentIntent=useRef(null)
 const q=useQuery({...listQuery,queryFn:()=>{const priority=recentIntent.current===intentKey?'background':'foreground';recentIntent.current=intentKey;return recentData(owner,priority,botChat)},enabled:!!owner,refetchOnMount:true,refetchOnWindowFocus:!menu,refetchInterval:menu?false:15000})
 useEffect(()=>{if(q.data)recentIntent.current=intentKey},[intentKey,q.data])
 useEffect(()=>{
  if(latestIntent.current&&latestIntent.current.key!==intentKey){latestIntent.current=null;setBusy(false)}
 },[intentKey])
 const refetchRecent=()=>{
  if((queryState()??q).fetchStatus==='idle')recentIntent.current=null
  return q.refetch({cancelRefetch:false})
 }
 const rows=recentRows(q.data,settings)
 const legacyActivity=useRowActivity(menu||protocol!==1?null:owner,rows),activity=projection?.states??legacyActivity
 const projectIntent=useRef(0)
 const projects=useQuery({queryKey:['sessioncrew','projects',...key,projectGeneration],queryFn:()=>{const priority=projectIntent.current===projectGeneration?'background':'foreground';projectIntent.current=projectGeneration;return projectData(owner,priority)},enabled:!!owner&&!menu,retry:false,gcTime:projectRetention})
 const routeStatus=phase==='loading'?tr('session.findingRoute'):localizeError(phase)||tr('common.connectionNotReady')
 const listStatus=q.isError?tr(!menu&&rows?.length?'session.refreshFailure':'session.loadFailure',localizeError(errorMessage(q.error,tr)||tr('errors.unknown'))):q.fetchStatus==='idle'||(menu&&q.fetchStatus==='paused')?tr('common.connectionNotReady'):tr('session.loading')
 const retryList=()=>jsx('button',{type:'button',disabled:q.isFetching,onClick:()=>void refetchRecent(),children:tr('common.retry')},'retry')
 const openLatest=async()=>{
  if(latestIntent.current||rowLock.current||menu.quickOpens?.has(intentKey)||!liveMenuOwner())return
  const current=queryState()??q
  const visible=recentRows(current.data,menu.getSettings())
  if((!menu.quickOpens&&!visible?.length)||current.fetchStatus==='paused'||current.status==='error'&&current.fetchStatus!=='fetching')return
  if(current.fetchStatus==='idle'&&recentFresh(current))return visible?.length?open(visible[0].id):undefined
  // Join a running request or refresh this exact query key, never open stale rows.
  const intent={key:intentKey,updatedAt:current.dataUpdatedAt,updateCount:current.dataUpdateCount}
  latestIntent.current=intent;setBusy(true);setError('')
  let latest
  try{
   const result=await refetchRecent()
   const next=queryState()??result
   const advanced=next.dataUpdatedAt>intent.updatedAt||next.dataUpdateCount>intent.updateCount
   if(latestIntent.current===intent&&result.status==='success'&&next.fetchStatus==='idle'&&advanced&&recentFresh(next)&&liveMenuOwner())latest=recentRows(next.data,menu.getSettings())?.[0]
  }finally{
   if(latestIntent.current===intent){latestIntent.current=null;if(menuIsCurrent())setBusy(false)}
  }
  if(latest)await open(latest.id)
 }
 const clearMarks=(target,isCurrent=()=>true)=>marks?.clearAll(target).catch(e=>{if(isCurrent())setError({message:()=>tr('session.unreadFailure',errorMessage(e,tr)||tr('errors.unknown'))})})
 const rowUnread=id=>completion.watermark(owner,id).length>0||!!marks?.find(owner,id)?.unread
 const rowActions=useSessionRowActions({owner,panel,rows,marks,completion,isUnread:rowUnread,open,setError})
 useEffect(()=>{
  if(!menu?.quickOpens)return
  if(q.fetchStatus==='paused'&&latestIntent.current){latestIntent.current=null;setBusy(false)}
  // Wait only for the route already loading for this gesture, not later retries.
  if(quickStarted.current||!owner&&phase==='loading')return
  quickStarted.current=true
  if(owner)void openLatest()
 },[menu?.quickOpens,owner,phase,intentKey,q.fetchStatus])
 if(menu){
  const loading=owner?q.fetchStatus==='fetching':phase==='loading'
  const issue=owner?(!loading&&(q.isError||q.isPaused||q.isPending)?listStatus:null):loading?null:routeStatus
  const canOpen=owner&&!issue&&!!rows?.length
  const latestLabel=canOpen||issue?'session.openLatest':loading?'session.loadingLatest':'session.noRecentSessions'
  const canRead=completion.coverageReady&&completion.covers(menu.owner.name)||marks?.canClear(menu.owner)
  // Keep the first action focusable while the fresh list is loading.
  const action=(label,icon,disabled,run)=>jsxs('button',{type:'button','aria-disabled':disabled||undefined,onClick:()=>{if(!disabled&&!rowLock.current&&!latestIntent.current&&menuIsCurrent())void run()},children:[sdk.Codicon?jsx(sdk.Codicon,{name:icon,size:'0.875rem','aria-hidden':true}):null,label]})
  const markAll=async()=>{
   rowLock.current=true;setBusy(true);setError('')
   try{await Promise.all([completion.ackAll(menu.owner,menuIsCurrent),clearMarks(menu.owner,menuIsCurrent)])}finally{rowLock.current=false;if(menuIsCurrent())setBusy(false)}
  }
  return jsxs(React.Fragment,{children:[action(tr(latestLabel),'history',busy||!canOpen,openLatest),action(tr('completion.markAllRead'),'check-all',busy||!canRead,markAll),issue?jsx('small',{role:'alert',children:issue}):null,error?jsx('small',{role:'alert',children:localizeError(error)}):null]})
 }

 const reserve=baseCount*recentRowHeight
 const recentLayout={minHeight:0,display:'flex',flexDirection:'column',flex:'1 1 auto'},recentList={...s.sessions,minHeight:0,height:reserve,flex:'1 1 auto',maxHeight:reserve,overflowY:'auto'}
 const placeholder=(children,center=false)=>jsx('div',{'data-recent-list':true,style:center?{...recentList,display:'grid',placeItems:'center'}:recentList,children})
 const listReady=!!owner&&!q.isPending&&(!q.isError||!!rows?.length)
 const readDisabled=!listReady||!completion.coverageReady&&!marks?.canClear(owner)
 // Pins and the filter only arrange this list; openLatest keeps the activity order of `rows`.
 const labels=marks?.labels??builtInLabels,labelOf=row=>marks?.find(owner,row.id)?.label??null
 const labelCounts=labels.map(label=>({id:label.id,color:labelColor(label.color),name:labelName(tr,label),count:(rows??[]).filter(row=>labelOf(row)===label.id).length})).filter(x=>x.count)
 const activeFilter=labelCounts.some(x=>x.id===labelFilter)?labelFilter:null
 if(labelFilter&&!activeFilter)setLabelFilter(null)
 const listed=(rows??[]).filter(row=>!activeFilter||labelOf(row)===activeFilter).sort((a,b)=>!!b.pinned-!!a.pinned)
 const readLabel=tr('session.markAllRead')
 const readIcon=sdk.Codicon?jsx(sdk.Codicon,{name:'check-all',size:'0.75rem','aria-hidden':true}):jsx('svg',{'aria-hidden':true,width:'0.75rem',height:'0.75rem',viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:1.3,strokeLinecap:'round',strokeLinejoin:'round',children:jsx('path',{d:'m1 8 3 3 6-6m-3 6 1 1 7-7'})})
 const header=jsxs('div',{'data-recent-header':true,style:{height:'clamp(12px, 4vh, 20px)',marginTop:'clamp(0px, calc(4vh - 12px), 8px)',marginBottom:'clamp(0px, calc(2vh - 6px), 4px)',flexShrink:0,display:'flex',alignItems:'center',justifyContent:'space-between',padding:`0 ${recentRowPaddingRight}px 0 ${recentRowPadding}px`},children:[
  jsx('h2',{style:{margin:0,fontSize:11,fontWeight:600,lineHeight:'12px',color:'var(--ui-accent)',flexShrink:0},children:tr('session.heading')}),
  labelCounts.length?jsx(LabelFilters,{items:labelCounts,active:activeFilter,onPick:setLabelFilter}):null,
  jsx('span',{title:readLabel,style:{...recentChevron,display:'flex',justifyContent:'center',height:'100%'},children:jsx('button',{
   'data-completion-read-all':true,type:'button','aria-label':readLabel,disabled:readDisabled,onClick:()=>{setError('');void completion.ackAll(owner);void clearMarks(owner)},
   style:{...s.button,display:'grid',placeItems:'center',width:recentActionSize,flexShrink:0,height:'100%',padding:0,border:0,cursor:readDisabled?'default':'pointer',opacity:readDisabled ? .55 : 1,pointerEvents:readDisabled?'none':undefined},children:readIcon
  })})
 ]})
 const footer=jsx('div',{'data-recent-footer':true,style:{display:'flex',alignItems:'center',justifyContent:'center',height:18,flexShrink:0},children:listReady&&atBottom&&count<listed.length?jsx('button',{'data-recent-more':true,type:'button',onClick:()=>setPage(previous=>({...previous,extra:previous.extra+10})),style:{...s.button,border:0,padding:'0 8px',height:18,lineHeight:'18px'},'aria-label':tr('session.showMore'),children:tr('common.loadMore')}):null})
 const ellipsis={whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',minWidth:0}
 const projectLabel=id=>projects.isError?tr('project.loadFailed'):projects.isPending?tr('project.loading'):(typeof projects.data?.labels?.[id]==='object'?tr(projects.data.labels[id].fallback):projects.data?.labels?.[id])||tr('project.uncategorized')
 const unreadLabel=id=>tr(completion.watermark(owner,id).length?'completion.unread':'session.unread')
 // The text gives way to the marker behind it, which stays whole.
 const line=(tag,title,text,style,marker)=>marker?jsxs(tag,{title,style:{...style,display:'flex',alignItems:'center',minWidth:0},children:[jsx('span',{style:ellipsis,children:text}),marker]}):jsx(tag,{title,style:{...ellipsis,...style,display:'block'},children:text})
 // Sixteen emoji are wider than the text column. With the line's flex-end they reach into the row's left
 // padding instead of under the menu button; the auto margin keeps every other label beside its project.
 const rowLabel=id=>{const label=id&&labels.find(l=>l.id===id);return label?jsxs('span',{'data-session-label':id,style:{...labelText,flex:'none',margin:'0 auto 0 8px',color:'var(--ui-text-secondary)'},children:[labelDot(labelColor(label.color),7),labelName(tr,label)]}):null}
 const content=!owner?placeholder([jsx('span',{children:routeStatus},'message'),phase!=='loading'?jsx('button',{onClick:retryRoutes,children:tr('common.retry')},'retry'):null]):q.isPending?placeholder(listStatus,q.fetchStatus!=='idle'):!listReady?placeholder([jsx('span',{role:'alert',children:listStatus},'message'),retryList()]):jsxs(React.Fragment,{children:[
  jsx('style',{children:rowArcCss}),
  jsx(RecentScroll,{style:recentList,revision:Math.min(count,listed.length),onBottomChange:setAtBottom,children:listed.length?listed.slice(0,count).map(row=>jsxs('div',{'data-recent-item':true,style:{position:'relative',height:recentRowHeight},children:[jsxs('button',{'data-recent-row':true,type:'button',disabled:busy,onClick:()=>open(row.id),style:{position:'relative',height:recentRowHeight,boxSizing:'border-box',minWidth:0,width:'100%',display:'flex',alignItems:'center',textAlign:'left',color:'inherit',border:0,borderRadius:7,padding:`9px ${recentRowPaddingRight+recentChevron.width+10}px 9px ${recentRowPadding}px`,background:'transparent',cursor:'pointer'},children:[['working','background'].includes(activity[row.id])?jsx('span',{'data-session-arc':true,'aria-hidden':true}):null,jsx('span',{'data-session-indicator':true,style:{position:'absolute',left:0,top:0,pointerEvents:'none'},children:activity[row.id]==='waiting'?jsx('span',{'data-session-waiting':true,role:'img','aria-label':tr('sessionActivity.waiting'),title:tr('sessionActivity.waiting'),style:{display:'block',fontSize:14,lineHeight:1},children:'✋'}):(projection||activity[row.id]!=='background')&&rowUnread(row.id)?jsx('span',{'data-session-completion-badge':true,role:'img','aria-label':unreadLabel(row.id),title:unreadLabel(row.id),style:{...unreadCircle,display:'block',position:'relative',left:-2,top:-2}}):null}),jsxs('span',{style:{minWidth:0,flex:'1 1 auto'},children:[line('strong',row.title||tr('session.untitled'),row.title||tr('session.untitled'),{fontSize:12,color:'var(--ui-text-primary)'},row.pinned&&sdk.Codicon?jsx('span',{'data-session-pinned':true,role:'img','aria-label':tr('session.pinned'),title:tr('session.pinned'),style:{flex:'none',display:'inline-flex',marginLeft:4,color:'var(--ui-text-secondary)'},children:jsx(sdk.Codicon,{name:'pinned',size:'0.75rem','aria-hidden':true})}):null),line('span',projectLabel(row.id),'▧ '+projectLabel(row.id),{fontSize:11,marginTop:0,justifyContent:'flex-end'},rowLabel(labelOf(row)))]})]}),rowActions.menu(row,busy)]},row.id)):tr('session.empty')},baseCount),
  q.isError?jsxs('div',{role:'alert',children:[listStatus,retryList()]}):null,
  error?jsx('div',{role:'alert',children:localizeError(error)}):null,
  projects.isError?jsx('button',{onClick:()=>setProjectGeneration(n=>n+1),children:tr('project.retry')}):null
 ]})
 return jsxs('div',{style:recentLayout,children:[header,content,footer,rowActions.dialog]})
}
const labelText={display:'inline-flex',alignItems:'center',gap:4,whiteSpace:'nowrap'}
const labelDot=(color,size)=>jsx('span',{'aria-hidden':true,style:{flex:'none',width:size,height:size,borderRadius:'50%',background:color}})
// Whether a strip needs its compact form. The full width is only known while the full form is shown, so
// new content renders in full and is measured before paint.
function useCompact(strip,content){
 const [size,setSize]=useState({})
 const compact=size.content===content&&size.need>size.room
 React.useLayoutEffect(()=>{
  const el=strip.current
  const measure=()=>{
   const first=el.firstElementChild,last=el.lastElementChild,room=el.clientWidth,full=el.dataset.compact?null:last.offsetLeft+last.offsetWidth-first.offsetLeft
   setSize(old=>{const need=full??old.need;return old.content===content&&old.need===need&&old.room===room?old:{content,need,room}})
  }
  measure()
  if(typeof ResizeObserver==='undefined')return
  const observer=new ResizeObserver(measure);for(const x of [el,...el.children])observer.observe(x)
  return()=>observer.disconnect()
 },[content])
 return compact
}
// Names give way to dot and count when they do not fit, and a strip still too long scrolls.
function LabelFilters({items,active,onPick}){
 const tr=useTranslator(),strip=useRef(null),compact=useCompact(strip,JSON.stringify(items.map(x=>[x.id,x.name,x.count])))
 return jsx('div',{'data-label-filters':true,'data-compact':compact||undefined,ref:strip,onWheel:e=>{if(!e.deltaX)e.currentTarget.scrollLeft+=e.deltaY},style:{display:'flex',alignItems:'center',gap:2,height:'100%',minWidth:0,flex:'1 1 auto',margin:'0 4px 0 6px',overflowX:'auto',overflowY:'hidden',scrollbarWidth:'none'},children:items.map(({id,color,name,count},i)=>{
  const hint=tr('session.showLabel',name,count),pressed=id===active
  return jsxs('button',{'data-label-filter':id,type:'button','aria-pressed':pressed,'aria-label':hint,title:hint,onFocus:e=>e.currentTarget.scrollIntoView?.({block:'nearest',inline:'nearest'}),onClick:()=>onPick(pressed?null:id),style:{...labelText,gap:3,flex:'none',height:'100%',maxHeight:18,marginLeft:i?0:'auto',padding:'0 3px',border:0,borderRadius:5,outlineOffset:-2,fontSize:10,lineHeight:'12px',cursor:'pointer',color:pressed?'var(--ui-text-primary)':'var(--ui-text-secondary)',background:pressed?'var(--ui-control-active-background)':'transparent'},children:[labelDot(color,6),compact?null:name,jsx('span',{children:count})]},id)
 })})
}
const unreadCircle={width:10,height:10,borderRadius:'50%',background:'var(--ui-red, #e53935)'}
function FolderBreadcrumbs({root,path,busy,go}){
 const tr=useTranslator()
 if(!root)return jsx('span',{children:tr('folder.loadingRoot')})
 const parts=path.split('/').filter(Boolean)
 return jsxs('nav',{'aria-label':tr('folder.hierarchy'),className:'shrink-0 flex flex-wrap items-center gap-1 border-b border-border/50 px-3 py-2 text-xs text-muted-foreground',children:[jsx('button',{type:'button',disabled:busy,onClick:()=>go('/'),className:'rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground',children:'/'}),...parts.map((part,i)=>jsx('button',{type:'button',disabled:busy,onClick:()=>go('/'+parts.slice(0,i+1).join('/')),className:'rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground',children:part},i))]})
}
function FolderBrowser({rest,valid,onCancel,onSelect,mkdirUnknown}){
 const tr=useTranslator()
 const [path,setPath]=useState(''),[items,setItems]=useState([]),[root,setRoot]=useState(null),[cursor,setCursor]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[directoryId,setDirectoryId]=useState(''),[folderName,setFolderName]=useState(null),[folderError,setFolderError]=useState(''),[creating,setCreating]=useState(false),[refreshPath,setRefreshPath]=useState(null)
 const seq=useRef(0),alive=useRef(false),rootRef=useRef(null),createLock=useRef(false)
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;seq.current++}},[])
 async function load(next,after=null){
  const n=++seq.current;setBusy(true);setError('');setFolderName(null)
  try{
   if(!valid()||typeof rest!=='function')throw new LocalizedError('errors.backendUnavailable')
   const data=await rest('/folders',{method:'POST',body:next===null?{}:{path:next,after,limit:50},timeoutMs:30000})
   if(!alive.current||n!==seq.current||!valid())return
   const absolute=p=>typeof p==='string'&&p.startsWith('/')&&(p==='/'||(!p.endsWith('/')&&!p.split('/').slice(1).some(x=>x==='.'||x==='..'||!x)))
   if(!data||data.scope!==(next===null?'gateway-hermes-root':'gateway-filesystem')||!absolute(data.root)||!absolute(data.path)||(next!==null&&data.path!==next)||(next===null&&data.path!==data.root)||typeof data.root_id!=='string'||!data.root_id||typeof data.directory_id!=='string'||!data.directory_id||!Array.isArray(data.directories)||data.directories.some(x=>typeof x!=='string'||!x||x==='.'||x==='..'||/[\\/]/.test(x))||!(data.next_after===null||typeof data.next_after==='string'))throw new LocalizedError('errors.folderFormat')
   if(rootRef.current&&(rootRef.current.id!==data.root_id||rootRef.current.path!==data.root))throw new LocalizedError('errors.rootChangedBrowser')
   rootRef.current={id:data.root_id,path:data.root,runtimeId:data.runtime_id};setRoot(rootRef.current);setPath(data.path);setItems(old=>after?[...old,...data.directories]:data.directories);setCursor(data.next_after);setDirectoryId(data.directory_id);setRefreshPath(null)
  }catch(e){if(alive.current&&n===seq.current)setError({message:()=>tr('folder.loadFailure',errorMessage(e,tr)||tr('errors.unknown'))})}finally{if(alive.current&&n===seq.current)setBusy(false)}
 }
 useEffect(()=>{void load(null)},[])
 async function createFolder(){
  const name=(folderName||'').trim();if(createLock.current||mkdirUnknown.current||!directoryId||!valid())return
  if(!name||name==='.'||name==='..'||/[\\/\0]/.test(name)||name.length>255){setFolderError({message:()=>tr('folder.invalidName')});return}
  createLock.current=true;setCreating(true);setFolderError('');mkdirUnknown.current=true
  try{const result=await rest('/folders/mkdir',{method:'POST',body:{path,name,root_id:root.id,parent_id:directoryId},timeoutMs:30000});if(!result||result.root_id!==root.id||result.parent_id!==directoryId||result.name!==name||result.path!==(path==='/'?'':path)+'/'+name||typeof result.directory_id!=='string'||!result.directory_id)throw new LocalizedError('errors.responseFormat');mkdirUnknown.current=false;if(alive.current&&valid()){setRefreshPath(path);await load(path)}}
  catch(e){if(alive.current)setFolderError({message:()=>tr('folder.unknownFailure',errorMessage(e,tr)||'')})}finally{createLock.current=false;if(alive.current)setCreating(false)}
 }
 const D=sdk.Dialog,C=sdk.DialogContent,T=sdk.DialogTitle,Desc=sdk.DialogDescription,B=sdk.Button,G=sdk.Codicon,I=sdk.Input
 const row=(name,disabled,onClick)=>jsxs('button',{type:'button',disabled,onClick,className:'row-hover flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-(--ui-text-secondary) hover:text-foreground disabled:pointer-events-none disabled:opacity-40',children:[jsx(G,{name:'folder',size:'0.875rem','aria-hidden':true}),jsx('span',{className:'min-w-0 truncate',children:name})]},name)
 return jsx(D,{open:true,onOpenChange:open=>{if(!open)onCancel()},children:jsxs(C,{className:'h-[min(36rem,calc(100vh-4rem))] max-w-lg',bodyClassName:'flex min-h-0 flex-col gap-0 overflow-hidden p-0',onInteractOutside:e=>e.preventDefault(),onEscapeKeyDown:e=>{if(folderName!==null){e.preventDefault();setFolderName(null);setFolderError('')}},children:[
 jsxs('div',{className:'shrink-0 border-b border-border/70 px-4 py-3',children:[jsx(T,{className:'text-sm',children:tr('folder.choose')}),jsx(Desc,{className:'mt-1 text-xs',children:tr('folder.description')})]}),
 jsxs('div',{className:'flex min-h-0 flex-1 flex-col','data-folder-browser':true,children:[jsx(FolderBreadcrumbs,{root,path,busy:busy||creating,go:load}),jsxs('div',{className:'min-h-0 flex-1 overflow-y-auto p-2',children:[row('..',busy||creating||!path||path==='/',()=>load(path.slice(0,path.lastIndexOf('/'))||'/')),folderName!==null?jsxs('div',{className:'px-2 py-1',children:[jsxs('div',{className:'flex items-center gap-2',children:[jsx(G,{name:'new-folder',size:'0.875rem'}),jsx(I,{'aria-label':tr('folder.name'),autoFocus:true,disabled:creating,value:folderName,onChange:e=>{setFolderName(e.target.value);setFolderError('')},onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void createFolder()}},size:'sm'}),jsx(B,{'aria-label':tr('folder.create'),type:'button',disabled:creating||mkdirUnknown.current,onClick:createFolder,size:'icon-xs',variant:'ghost',children:jsx(G,{name:creating?'loading':'check',size:'0.875rem',spinning:creating})})]}),folderError?jsx('div',{role:'alert',className:'mt-1 pl-6 text-xs text-destructive',children:localizeError(folderError)}):null]}):null,...items.map(name=>row(name,busy||creating,()=>load((path==='/'?'':path)+'/'+name))),cursor?jsx(B,{type:'button',variant:'ghost',disabled:busy||creating,onClick:()=>load(path,cursor),children:tr('common.loadMore')}):null,error?jsx('div',{role:'alert',children:localizeError(error)}):null]})]}),
 jsxs('div',{className:'shrink-0 flex items-center justify-between gap-2 border-t border-border/70 px-4 py-3',children:[jsx('div',{className:'min-w-0 truncate text-xs text-muted-foreground',children:path}),jsxs('div',{className:'flex shrink-0 items-center gap-2',children:[jsx(B,{type:'button',size:'sm',variant:'ghost',disabled:!directoryId||busy||creating||folderName!==null||!!error||mkdirUnknown.current,onClick:()=>setFolderName(''),title:mkdirUnknown.current?tr('folder.unknownShort'):'',children:jsxs('span',{children:[jsx(G,{name:'new-folder',size:'0.875rem'}),tr('folder.new')]})}),jsx(B,{type:'button',size:'sm',variant:'ghost',onClick:onCancel,children:tr('common.cancel')}),jsx(B,{type:'button',size:'sm',disabled:busy||creating||!root||!!error||!valid(),onClick:()=>onSelect({path,rootId:root.id,directoryId,runtimeId:root.runtimeId}),children:tr('folder.selectCurrent')})]})]}),
 refreshPath&&error?jsx(B,{type:'button',disabled:busy,onClick:()=>load(refreshPath),children:tr('common.retryRefresh')}):mkdirUnknown?.current?jsx('small',{className:'px-4 pb-2 text-destructive',children:tr('folder.unknownRetry')}):null
 ]})})
}
const DialogRestContext=createContext(null)
const projectRowButton={...s.button,border:0,flex:'none'}
const projectMenuActions=[['rename','edit'],['appearance','symbol-color'],['copyPath','copy'],['delete','trash']]
const projectIcons=['folder-library','repo','rocket','beaker','flame','star-full','heart','zap','target','lightbulb','tools','device-desktop','device-mobile','terminal','dashboard','globe','broadcast','cloud','database','package','book','organization','bug','shield','key','gift','telescope','home']
const projectLabelText=(row,tr)=>typeof row.label==='object'?tr(row.label.fallback):row.label
const usableProjectPath=path=>typeof path==='string'&&!!path.trim()&&!path.includes('\0')
// The public transport dials route.profile and some paths inject it on the wire.
const storedProjectRoute=owner=>!!owner?.route&&typeof owner.name==='string'&&owner.route.profile===owner.name&&owner.name.trim()===owner.name&&owner.route.profile===owner.route.targetProfile&&owner.route.connectionId===owner.connectionId&&typeof host.requestProfile==='function'
const projectActionOwnerKey=owner=>JSON.stringify([owner?.connectionId,owner?.name])

function matchesProjectChange(change,result){
 if(!result||result.error)return false
 const {method,id,params}=change
 if(method==='projects.delete')return Array.isArray(result.projects)&&result.projects.every(p=>typeof p?.id==='string'&&p.id&&p.id!==id)
 const p=result.project
 return p?.id===id&&Object.entries(params).every(([field,value])=>(p[field]??'')===value)
}

function ProjectRowDialog({action,close,restoreFocus,valid,onSave}){
 const tr=useTranslator()
 const {kind,target}=action,{row,label,owner}=target
 const [name,setName]=useState(label),[color,setColor]=useState(row.color),[icon,setIcon]=useState(row.icon)
 const confirmation=kind==='delete'
 const content=kind==='rename'?jsx(sdk.Input,{'aria-label':tr('project.name'),value:name,onChange:e=>setName(e.target.value),autoFocus:true}):kind==='appearance'?jsxs(React.Fragment,{children:[
  jsx(sdk.ColorSwatches,{swatches:sdk.PROFILE_SWATCHES,value:color||null,onChange:value=>setColor(value??''),clearLabel:tr('project.clearColor')}),
  jsx('div',{className:'mt-2 grid grid-cols-6 gap-1.5',role:'group','aria-label':tr('project.icon'),children:[...new Set([...projectIcons,...(icon?[icon]:[]),''])].map(value=>jsx('button',{type:'button',className:'grid aspect-square place-items-center rounded-md hover:bg-(--ui-control-hover-background)','aria-label':value||tr('project.clearIcon'),'aria-pressed':icon===value,onClick:()=>setIcon(value),children:jsx(sdk.Codicon,{name:value||'circle-slash',size:'0.875rem','aria-hidden':true,style:{color:icon===value?color||undefined:undefined}})},value))})
 ]}):null
 const changes=kind==='rename'?(name.trim()&&name.trim()!==label?{name:name.trim()}:{}):kind==='appearance'?{...(color!==row.color?{color}:{}),...(icon!==row.icon?{icon}:{})}:{}
 return jsx(sdk.Dialog,{open:true,onOpenChange:open=>{if(!open)close()},children:jsxs(sdk.DialogContent,{className:'max-w-md',onInteractOutside:e=>e.preventDefault(),onCloseAutoFocus:restoreFocus,children:[
  jsxs(sdk.DialogHeader,{children:[jsx(sdk.DialogTitle,{children:tr('project.'+kind)}),jsx(sdk.DialogDescription,{children:tr(confirmation?'project.deleteTarget':'project.actionTarget',label,owner.name)})]}),
  jsxs('form',{onSubmit:e=>{e.preventDefault();if(valid()&&(confirmation||Object.keys(changes).length))onSave(changes)},children:[content,jsxs(sdk.DialogFooter,{className:'mt-3',children:[jsx(sdk.Button,{type:'button',variant:'ghost',onClick:close,autoFocus:confirmation,children:tr('common.cancel')}),jsx(sdk.Button,{type:'submit',variant:confirmation?'destructive':'default',disabled:!valid()||(!confirmation&&!Object.keys(changes).length),children:tr(confirmation?'project.delete':'common.save')})]})]})
 ]})})
}

function useProjectRowActions({owner,isCurrent,getLiveOwner,projectOpen,choices,queryKey,key,createdProjects,rowLayer,rowChanges,dialogActive,refreshRowChanges}){
 const tr=useTranslator()
 const [dialog,setDialog]=useState(null),[menuId,setMenuId]=useState(null),[notice,setNotice]=useState('')
 const layer=useRef(null),panel=useRef(null),latest=useRef(null)
 const ownerKey=projectActionOwnerKey(owner),pending=rowChanges.current.get(ownerKey)
 const qualified=storedProjectRoute(owner)&&typeof sdk.gatewayActivationEpoch==='function'&&typeof host.activeConnectionId==='function'
 const epoch=sdk.gatewayActivationEpoch?.()
 React.useLayoutEffect(()=>{latest.current={projectOpen,choices};return()=>{latest.current=null}},[projectOpen,choices])
 React.useLayoutEffect(()=>{
  panel.current={}
  setDialog(null);setMenuId(null);setNotice('')
  return()=>{panel.current=null;clearLayer()}
 },[projectOpen,epoch])
 React.useLayoutEffect(()=>{
  const target=layer.current?.target
  if(target&&(!inScope(target)||!currentRow(target))){clearLayer();setMenuId(null);setDialog(null)}
 })

 function capture(row,trigger){
  return {row,trigger,label:row?projectLabelText(row,tr):'',owner:{...owner,route:{...owner.route}},
   epoch:sdk.gatewayActivationEpoch?.(),profile:host.state.gatewayProfile.get(),panel:panel.current}
 }
 function inScope(target){
  if(!target?.panel||target.panel!==panel.current||!latest.current?.projectOpen||!isCurrent()||host.state.gatewayProfile.get()!==target.profile||sdk.gatewayActivationEpoch?.()!==target.epoch)return false
  const current=getLiveOwner(launchDestination(target.owner))
  return !!current&&current.name===target.owner.name&&current.route?.mode===target.owner.route?.mode
 }
 function wireAvailable(connectionId,activation){return qualified&&Number.isSafeInteger(activation)&&host.activeConnectionId()===connectionId}
 function wireScope(target){return inScope(target)&&wireAvailable(target.owner.connectionId,target.epoch)}
 function currentRow(target){
  const matches=latest.current?.choices.filter(row=>row.id===target.row.id)
  return matches?.length===1&&matches[0].stored===target.row.stored&&matches[0].isAuto===target.row.isAuto?matches[0]:null
 }
 function actionValid(target){return wireScope(target)&&!!target.row?.stored&&typeof target.row.id==='string'&&!!target.row.id&&!!currentRow(target)}
 function guard(ok){if(!ok)throw new LocalizedError('project.routeUnverified')}
 function setLayer(kind,target){layer.current={kind,target};rowLayer.current=layer.current}
 function clearLayer(){if(rowLayer.current===layer.current)rowLayer.current=null;layer.current=null}
 function restoreFocus(target,event){event.preventDefault();if(inScope(target))target.trigger?.focus({preventScroll:true})}
 function closeDialog(){clearLayer();setDialog(null)}

 const cacheFilter={queryKey:queryKey.slice(0,-1)}
 function invalidate(){return sdk.queryClient.invalidateQueries({...cacheFilter,refetchType:'none'})}
 function clearOverlay(id){
  const rows=createdProjects.current.get(key)
  if(rows)createdProjects.current.set(key,rows.filter(p=>p.id!==id))
 }
 function rpc(target,method,params,check=()=>guard(wireScope(target))){
  return requestOwner(target.owner,method,{...params,profile:target.owner.route.targetProfile},'foreground',check)
 }
 async function reconcile(target,change){
  const list=await rpc(target,'projects.list',{})
  guard(wireScope(target))
  if(list?.error||!Array.isArray(list?.projects)||list.projects.some(p=>typeof p?.id!=='string'||!p.id))throw new LocalizedError('errors.projectFormat')
  const entries=list.projects.filter(p=>p.id===change.id)
  if(entries.length>1||!matchesProjectChange(change,{...list,project:entries[0]}))throw new LocalizedError('errors.projectFormat')
  change.acknowledged=true
  if(change.method==='projects.delete')clearOverlay(change.id)
  await sdk.queryClient.cancelQueries(cacheFilter)
  guard(wireScope(target))
  const tree=await projectData(target.owner,'foreground',()=>guard(wireScope(target)))
  guard(wireScope(target))
  const found=tree.choices.find(p=>p.stored&&p.id===change.id)
  if(change.method==='projects.delete'?found:!found||Object.entries(change.params).some(([field,value])=>found[field==='name'?'label':field]!==value))throw new LocalizedError('errors.projectFormat')
  clearOverlay(change.id)
  sdk.queryClient.setQueriesData(cacheFilter,tree)
  rowChanges.current.delete(ownerKey)
 }
 async function run(target,kind,params={},retry=null){
  if(retry?(!wireScope(target)||retry.inflight||rowChanges.current.get(ownerKey)!==retry):(!actionValid(target)||rowChanges.current.has(ownerKey)))return
  const change=retry||{id:target.row.id,label:target.label,method:kind==='delete'?'projects.delete':'projects.update',params,sent:false,acknowledged:false}
  rowChanges.current.set(ownerKey,change);change.inflight=true;refreshRowChanges(n=>n+1);setNotice('')
  try{
   if(!retry){
    const result=await rpc(target,'projects.get',{id:change.id},()=>guard(actionValid(target)))
    guard(actionValid(target))
    const project=result?.project
    if(result?.error||project?.id!==change.id||project.archived||typeof project.name!=='string'||(kind==='delete'&&project.name!==target.label))throw new LocalizedError('project.readFailed')
   if(change.method==='projects.update'){
     change.params=Object.fromEntries(Object.entries(params).filter(([field,value])=>(project[field]??'')!==value))
     if(!Object.keys(change.params).length)return
    }
    const receipt=await rpc(target,change.method,{id:change.id,...change.params},()=>{guard(actionValid(target));change.sent=true})
    guard(wireScope(target))
    if(!matchesProjectChange(change,receipt))throw new LocalizedError('errors.responseFormat')
    change.acknowledged=true
    if(kind==='delete')clearOverlay(change.id)
   }
   await reconcile(target,change)
  }catch{
   if(!change.sent&&inScope(target))setNotice('project.readFailed')
  }finally{
   if(!change.sent)rowChanges.current.delete(ownerKey)
   else if(rowChanges.current.get(ownerKey)===change){try{void invalidate().catch(()=>{})}catch{}}
   change.inflight=false
   refreshRowChanges(n=>n+1)
  }
 }
 async function pick(kind,target){
  const row=currentRow(target)
  if(!inScope(target)||!row)return
  setNotice('')
  if(kind==='copyPath'){
   try{const path=row.copyPath;if(!usableProjectPath(path))return
    if(typeof sdk.writeClipboardText==='function')await sdk.writeClipboardText(path)
    else await navigator.clipboard.writeText(path)
   }catch{if(inScope(target))setNotice('project.copyFailed')}
   return
  }
  if(!actionValid(target)||rowChanges.current.has(ownerKey))return
  setLayer('dialog',target);setDialog({kind,target})
 }

 function menu(row){
  if(!owner||!['DropdownMenu','DropdownMenuContent','DropdownMenuItem','DropdownMenuTrigger','Codicon'].every(k=>sdk[k])||!row.stored&&!row.isAuto)return null
  const label=projectLabelText(row,tr)
  const editor=['Dialog','DialogContent','DialogHeader','DialogTitle','DialogDescription','DialogFooter','Button','Input'].every(k=>sdk[k])
  const reason=!row.isAuto&&!wireAvailable(owner.connectionId,epoch)?'project.routeUnverified':null
  // Use the button's ref without changing the row's sibling/size contract.
  let button=null
  return jsxs(sdk.DropdownMenu,{modal:false,open:menuId===row.id,onOpenChange:open=>{
   if(open){if(dialogActive.current||layer.current?.kind==='dialog')return;setLayer('menu',capture(row,button));setMenuId(row.id)}
   else{setMenuId(id=>id===row.id?null:id);if(layer.current?.kind==='menu'&&layer.current.target.row.id===row.id)clearLayer()}
  },children:[
   jsx(sdk.DropdownMenuTrigger,{asChild:true,children:jsx('button',{type:'button',ref:node=>{button=node},'data-project-menu':true,'aria-label':tr('project.menu',label),style:projectRowButton,onClick:e=>e.stopPropagation(),children:jsx(sdk.Codicon,{name:'kebab-vertical',size:'0.75rem','aria-hidden':true})})}),
   jsxs(sdk.DropdownMenuContent,{align:'end',style:{zIndex:51},onCloseAutoFocus:e=>{if(layer.current?.kind==='dialog'||!isCurrent())e.preventDefault()},children:[
    ...projectMenuActions.filter(([kind])=>!row.isAuto||kind==='copyPath').map(([kind,icon])=>{
     const explanation=kind==='copyPath'?null:reason
     const disabled=kind==='copyPath'?!usableProjectPath(row.copyPath):!!reason||!!pending||!editor||kind==='appearance'&&(!sdk.ColorSwatches||!sdk.PROFILE_SWATCHES)
     return jsxs(sdk.DropdownMenuItem,{disabled,variant:kind==='delete'?'destructive':'default','aria-description':explanation?tr(explanation):undefined,onSelect:()=>{const target=layer.current?.target;if(target?.row.id===row.id)void pick(kind,target)},children:[jsx(sdk.Codicon,{name:icon,size:'0.875rem','aria-hidden':true}),tr('project.'+kind)]},kind)
    }),reason?jsx('small',{'aria-hidden':true,style:{display:'block',maxWidth:'14rem',fontSize:11,padding:'4px 6px',color:'var(--ui-text-secondary)'},children:tr(reason)}):null
   ]})
  ]})
 }
 return {menu,dialog:dialog?jsx(ProjectRowDialog,{action:dialog,close:closeDialog,restoreFocus:e=>restoreFocus(dialog.target,e),valid:()=>actionValid(dialog.target),onSave:params=>{if(layer.current?.kind!=='dialog'||layer.current.target!==dialog.target||rowChanges.current.has(ownerKey)||!actionValid(dialog.target))return;closeDialog();void run(dialog.target,dialog.kind,params)}}):null,
  notice:notice||pending?.sent&&!pending.inflight?jsxs('div',{role:'alert',style:{fontSize:12,overflowY:'auto',flexShrink:1},children:[notice?tr(notice):tr(pending.acknowledged?'project.actionRefreshFailed':'project.changeUnknown',pending.label),!notice&&qualified?jsx(sdk.Button,{type:'button',size:'sm',variant:'ghost',onClick:()=>void run(capture(null,null),null,{},pending),children:tr('project.checkChange')}):null]}):null}
}

function SessionRenameDialog({target,close,restoreFocus,valid,onSave}){
 const tr=useTranslator(),input=useRef(null),title=target.row.title.trim(),[name,setName]=useState(target.row.title),next=name.trim()
 const ready=!!next&&next!==title&&valid()
 return jsx(sdk.Dialog,{open:true,onOpenChange:open=>{if(!open)close()},children:jsxs(sdk.DialogContent,{className:'max-w-md','data-session-rename':true,onInteractOutside:e=>e.preventDefault(),onOpenAutoFocus:e=>{e.preventDefault();input.current?.focus();input.current?.select()},onCloseAutoFocus:restoreFocus,children:[
  jsxs(sdk.DialogHeader,{children:[jsx(sdk.DialogTitle,{children:tr('session.renameTitle')}),jsx(sdk.DialogDescription,{children:tr('session.actionTarget',target.title,target.owner.name)})]}),
  jsxs('form',{onSubmit:e=>{e.preventDefault();if(ready)onSave(next)},children:[jsx(sdk.Input,{ref:input,'aria-label':tr('session.name'),value:name,onChange:e=>setName(e.target.value)}),jsxs(sdk.DialogFooter,{className:'mt-3',children:[jsx(sdk.Button,{type:'button',variant:'ghost',onClick:close,children:tr('common.cancel')}),jsx(sdk.Button,{type:'submit',disabled:!ready,children:tr('common.save')})]})]})
 ]})})
}
const sessionMenuWidth=24,sessionActionsRunning=new Set()
// Choosing the current label again clears it.
const labelItems=(tr,item,labels,current,disabled,choose)=>labels.map(({id,name,color})=>item('label:'+id,labelName(tr,{id,name}),jsx('span',{'aria-hidden':true,style:{flex:'none',width:14,display:'grid',placeItems:'center'},children:labelDot(labelColor(color),8)}),disabled,target=>choose(target,current===id?null:id),{role:'menuitemcheckbox','aria-checked':current===id},current===id?jsx(sdk.Codicon,{name:'check',size:'0.875rem','aria-hidden':true,style:{marginLeft:'auto'}}):null))
function useSessionRowActions({owner,panel,rows,marks,completion,isUnread,open,setError}){
 const tr=useTranslator(),[menuId,setMenuId]=useState(null),[dialog,setDialog]=useState(null),[,refresh]=useState(0)
 const mounted=useRef(null),layer=useRef(null)
 function setLayer(kind,target){layer.current={kind,target};panel.rowLayer.current=layer.current}
 function clearLayer(){if(panel&&panel.rowLayer.current===layer.current)panel.rowLayer.current=null;layer.current=null}
 React.useLayoutEffect(()=>{mounted.current={};return()=>{mounted.current=null;clearLayer()}},[])
 const capture=(row,trigger)=>({row,trigger,title:row.title||tr('session.untitled'),owner:{...owner,route:{...owner.route}},epoch:sdk.gatewayActivationEpoch?.(),profile:host.state.gatewayProfile.get(),mount:mounted.current})
 const inScope=target=>!!target?.mount&&target.mount===mounted.current&&panel.isCurrent()&&host.state.gatewayProfile.get()===target.profile&&sdk.gatewayActivationEpoch?.()===target.epoch&&!!panel.getLiveOwner(launchDestination(target.owner))
 // A list or label refresh can remove the row under an open menu.
 React.useLayoutEffect(()=>{
  const {kind,target}=layer.current||{}
  if(target&&(!inScope(target)||!rows?.some(row=>row.id===target.row.id)||kind==='menu'&&!target.trigger?.isConnected)){clearLayer();setMenuId(null);setDialog(null)}
 })
 const fail=(target,key,error)=>{if(inScope(target))setError({message:()=>tr(key,errorMessage(error,tr)||tr('errors.unknown'))})}
 async function run(target,operation,payload,done,failure,report=fail){
  const key=sessionWriteKey(target.owner,target.row.id)
  if(!inScope(target)||sessionActionsRunning.has(key))return
  sessionActionsRunning.add(key);refresh(n=>n+1);setError('')
  try{await done(await mutateSession(target.owner,target.row.id,operation,payload))}
  catch(error){report(target,typeof failure==='function'?failure(error):failure,error)}
  finally{sessionActionsRunning.delete(key);refresh(n=>n+1)}
 }
 const rename=(target,title)=>run(target,'rename',{title},result=>patchRecent(target.owner,target.row.id,{title:typeof result?.title==='string'&&result.title?result.title:title}),'session.renameFailure')
 const pin=(target,pinned)=>run(target,'sidebar',{pinned},()=>patchRecent(target.owner,target.row.id,{pinned}),'session.pinFailure')
 const refreshList=target=>void sdk.queryClient?.invalidateQueries?.(recentOwnerFilter(target.owner))
 // Only an answer from the gateway proves that no branch exists. Anything else is reported, never resent.
 const branch=target=>run(target,'branch',{},async result=>{
  const id=result?.branched_session_id
  if(typeof id!=='string'||!id)throw new Error(tr('errors.responseFormat'))
  refreshList(target)
  if(inScope(target))await open(id)
 },error=>{
  if(error instanceof LocalizedError||error?.data!=null||error?.code!=null)return 'session.branchFailure'
  refreshList(target)
  return 'session.branchUnknown'
 })
 // The native dialog shows what this throws and stays open.
 const remove=async target=>{
  if(!inScope(target)||sessionActionsRunning.has(sessionWriteKey(target.owner,target.row.id)))throw Error(tr('errors.connectionChanged'))
  await run(target,'delete',{},result=>deleted(target,result),error=>deleteFailure(target,error),(_target,key,error)=>{throw Error(tr(key,errorMessage(error,tr)||tr('errors.unknown')))})
 }
 function deleted(target,result){
  void patchRecent(target.owner,target.row.id,null)
  // Its unread records would otherwise keep the avatar's red dot with no row left to clear it.
  readCompletion(target.row)
  marks?.refresh()
  leaveDeleted(target,new Set([target.row.id,...(Array.isArray(result?.deleted_ids)?result.deleted_ids:[])]))
 }
 // Only the chat in view moves on, to the session that a double-click on the avatar would open.
 function leaveDeleted(target,gone){
  const viewed=host.state.focusedSessionOwner?.get?.(),{connectionId,route}=target.owner
  if(!inScope(target)||!gone.has(host.state.focusedStoredSessionId?.get?.())||viewed&&(viewed.connectionId!==connectionId||viewed.profile!==route.profile))return
  const next=rows?.find(row=>!gone.has(row.id))
  if(next)void open(next.id)
  else void host.newChat?.({...route}).catch(error=>fail(target,'session.openFailure',error))
 }
 function deleteFailure(target,error){
  if(['session_busy','unknown_execution'].includes(error?.data?.reason))return 'session.deleteBusy'
  refreshList(target)
  return error instanceof LocalizedError||error?.data!=null||error?.code!=null?'session.deleteFailure':'session.deleteUnknown'
 }
 async function copyId(target){
  setError('')
  try{if(typeof sdk.writeClipboardText==='function')await sdk.writeClipboardText(target.row.id);else await navigator.clipboard.writeText(target.row.id)}
  catch(error){fail(target,'session.copyFailure',error)}
 }
 function mark(target,change,failure){setError('');void change().catch(error=>fail(target,failure,error))}
 const readCompletion=row=>void (completion.ackSession?completion.ackSession(owner,row.id):completion.ack(owner,row.id,completion.watermark(owner,row.id,true)))
 function setRead(target,row,read){
  if(!read){mark(target,()=>marks.markUnread(owner,row),'session.unreadFailure');return}
  readCompletion(row)
  if(marks)mark(target,()=>marks.clearUnread(owner.route.targetProfile,row.id),'session.unreadFailure')
 }
 function menu(row,busy){
  if(!panel||!owner||!['DropdownMenu','DropdownMenuContent','DropdownMenuItem','DropdownMenuSeparator','DropdownMenuTrigger','Codicon'].every(k=>sdk[k]))return null
  const title=row.title||tr('session.untitled'),labels=marks?.labels??builtInLabels,label=marks?.find(owner,row.id)?.label,unread=isUnread(row.id)
  const writable=typeof host.requestProfile==='function'&&typeof sdk.randomUuid==='function'&&!sessionActionsRunning.has(sessionWriteKey(owner,row.id))
  const editor=['Dialog','DialogContent','DialogHeader','DialogTitle','DialogDescription','DialogFooter','Button','Input'].every(k=>sdk[k])
  let button=null
  const item=(key,text,icon,disabled,act,extra,end)=>jsxs(sdk.DropdownMenuItem,{...extra,disabled,onSelect:()=>{const target=layer.current?.target;if(target?.row.id===row.id&&inScope(target))act(target)},children:[icon,text,end]},key)
  const action=(key,icon,disabled,act,extra)=>item(key,tr('session.'+key),jsx(sdk.Codicon,{name:icon,size:'0.875rem','aria-hidden':true}),disabled,act,extra)
  return jsxs(sdk.DropdownMenu,{modal:false,open:menuId===row.id,onOpenChange:show=>{
   if(show){if(panel.dialogActive.current||layer.current?.kind==='dialog')return;setLayer('menu',capture(row,button));setMenuId(row.id)}
   else{setMenuId(id=>id===row.id?null:id);if(layer.current?.kind==='menu'&&layer.current.target.row.id===row.id)clearLayer()}
  },children:[
   jsx(sdk.DropdownMenuTrigger,{asChild:true,children:jsx('button',{type:'button',ref:node=>{button=node},'data-session-menu':true,disabled:busy,'aria-label':tr('session.menu',title),style:{...s.button,position:'absolute',right:recentRowPaddingRight+(recentChevron.width-sessionMenuWidth)/2,top:(recentRowHeight-28)/2,width:sessionMenuWidth,height:28,display:'grid',placeItems:'center',padding:0,border:0,cursor:'pointer'},children:jsx(sdk.Codicon,{name:'kebab-vertical',size:'0.75rem','aria-hidden':true})})}),
   jsxs(sdk.DropdownMenuContent,{align:'end','aria-label':tr('session.menu',title),style:{zIndex:51},onCloseAutoFocus:e=>{if(layer.current?.kind==='dialog'||!panel.isCurrent())e.preventDefault()},children:[
    ...labelItems(tr,item,labels,label,!marks?.ready,(target,next)=>mark(target,()=>marks.setLabel(owner,row,next),'session.labelFailure')),
    labels.length?jsx(sdk.DropdownMenuSeparator,{},'actions'):null,
    row.botChat?null:action('rename','edit',!writable||!editor,target=>openDialog('rename',target)),
    row.botChat?null:action(row.pinned?'unpin':'pin','pin',!writable,target=>void pin(target,!row.pinned)),
    unread?action('markRead','mail-read',false,target=>setRead(target,row,true)):action('markUnread','mail',!marks?.ready,target=>setRead(target,row,false)),
    action('copyId','copy',false,target=>void copyId(target)),
    row.botChat?null:jsx(sdk.DropdownMenuSeparator,{},'work'),
    row.botChat?null:action('branch','repo-forked',!writable,target=>void branch(target)),
    row.botChat?null:jsx(sdk.DropdownMenuSeparator,{},'danger'),
    row.botChat?null:action('delete','trash',!writable||!sdk.ConfirmDialog,target=>openDialog('delete',target),{variant:'destructive'})
   ]})
  ]})
 }
 const closeDialog=()=>{clearLayer();setDialog(null)}
 const openDialog=(kind,target)=>{const next={...target,kind};setLayer('dialog',next);setDialog(next)}
 const restoreFocus=()=>{if(inScope(dialog))dialog.trigger?.focus({preventScroll:true})}
 // The host's dialog has no focus hook; its focus trap is gone after this turn.
 const closeConfirm=()=>{closeDialog();setTimeout(restoreFocus)}
 return {menu,dialog:!dialog?null:dialog.kind==='delete'
  ?jsx(sdk.ConfirmDialog,{open:true,destructive:true,title:tr('session.deleteTitle'),description:tr('session.deleteTarget',dialog.title),confirmLabel:tr('session.delete'),busyLabel:tr('session.deleting'),doneLabel:tr('session.deleted'),onClose:closeConfirm,onConfirm:()=>remove(dialog)})
  :jsx(SessionRenameDialog,{target:dialog,close:closeDialog,valid:()=>inScope(dialog),restoreFocus:e=>{e.preventDefault();restoreFocus()},onSave:title=>{if(layer.current?.target!==dialog||!inScope(dialog))return;closeDialog();void rename(dialog,title)}})}
}

function ProjectDialog({owner:ownerProp,ownerName,isCurrent,onClose,onCreated,onRefresh,unknownProjects}){
 const tr=useTranslator()
 const dialogRest=useContext(DialogRestContext)
 const [owner]=useState(()=>({...ownerProp,route:Object.freeze({...ownerProp.route})}))
 const [name,setName]=useState(''),[paths,setPaths]=useState([]),[browsing,setBrowsing]=useState(false),[scopeLost,setScopeLost]=useState(false),[idea,setIdea]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[generating,setGenerating]=useState(false),[created,setCreated]=useState(null),[refreshFailed,setRefreshFailed]=useState(false),[round,setRound]=useState(0),[ideaState,setIdeaState]=useState(''),[ideaError,setIdeaError]=useState('')
 const mkdirUnknown=useRef(false),alive=useRef(true),lock=useRef(false),generation=useRef(false),route=owner.route,unknownKey=JSON.stringify([route.connectionId,route.targetProfile])
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[])
 const activation=typeof sdk.useGatewayActivationEpoch==='function'?sdk.useGatewayActivationEpoch():null
 const [scope]=useState(()=>({connection:host.state.connectionId.get(),profile:host.state.gatewayProfile.get(),epoch:typeof sdk.gatewayActivationEpoch==='function'?sdk.gatewayActivationEpoch():null})),lost=useRef(false)
 const scopeValid=()=>!lost.current&&isCurrent()&&typeof scope.connection==='string'&&typeof host.activeConnectionId==='function'&&host.activeConnectionId()===scope.connection&&typeof scope.epoch==='number'&&sdk.gatewayActivationEpoch()===scope.epoch&&scope.connection===owner.connectionId&&scope.connection===owner.route.connectionId&&host.state.connectionId.get()===scope.connection&&host.state.gatewayProfile.get()===scope.profile
 useEffect(()=>{const check=()=>{if(host.state.connectionId.get()!==scope.connection||host.state.gatewayProfile.get()!==scope.profile){lost.current=true;setScopeLost(true);setPaths([]);setBrowsing(false)}};const a=host.state.connectionId.subscribe(check),b=host.state.gatewayProfile.subscribe(check);return ()=>{a();b()}},[])
 useEffect(()=>{if(activation!==scope.epoch){lost.current=true;setScopeLost(true);setPaths([]);setBrowsing(false)}},[activation])
 const visible=()=>alive.current&&isCurrent()
 const groups=[[tr('project.ideaCategoryNotes'),tr('project.ideaNotes')],[tr('project.ideaCategoryHabits'),tr('project.ideaHabits')],[tr('project.ideaCategoryLearning'),tr('project.ideaLearning')],[tr('project.ideaCategoryCreative'),tr('project.ideaCreative')],[tr('project.ideaCategoryExplore'),tr('project.ideaExplore')],[tr('project.ideaCategoryTools'),tr('project.ideaTools')]]
 async function generate(){if(generation.current||lock.current)return;generation.current=true;setGenerating(true);setError('');try{const res=await requestOwner(owner,'llm.oneshot',{instructions:'You generate a single, concrete project idea as a short IDEA.md body: a one-line summary, then 3-5 bullet goals. No preamble, no code fences, under 120 words.',input:name.trim()?`Project name: ${name.trim()}`:'Surprise me with a fun project.',temperature:1.0},'foreground');if(res?.error)throw Error(res.error.message||String(res.error));if(typeof res?.text!=='string'||!res.text.trim())throw new LocalizedError('errors.emptyGeneration');if(visible())setIdea(res.text.trim())}catch(e){if(visible())setError({message:()=>tr('project.ideaFailure',errorMessage(e,tr)||tr('errors.unknown'))})}finally{generation.current=false;if(visible())setGenerating(false)}}
 async function refresh(project){try{await projectData(owner,'foreground');await onRefresh();if(visible()){setRefreshFailed(false);setError('')}}catch(e){if(visible()){setRefreshFailed(true);setError({message:()=>tr('project.refreshFailure',project.id,errorMessage(e,tr)||tr('errors.unknown'))})}}}
 async function saveIdea(project,folder,text){
  if(!text.trim())return
  try{if(!scopeValid()||!visible()||!dialogRest||project.path!==folder.path||!folder.directoryId||!folder.runtimeId)throw Error('scope or selected directory identity unavailable');const result=await dialogRest('/folders/idea',{method:'POST',body:{path:folder.path,root_id:folder.rootId,directory_id:folder.directoryId,runtime_id:folder.runtimeId,project_id:project.id,owner:owner.route.targetProfile,content:text},timeoutMs:30000});if(!scopeValid()||!result||result.status!=='saved'||result.project_id!==project.id||result.owner!==owner.route.targetProfile||result.path!==(folder.path==='/'?'':folder.path)+'/IDEA.md')throw Error('save outcome unknown');if(visible()){setIdeaState('saved');setIdeaError('')}}catch(e){if(alive.current){setIdeaState('failed');setIdeaError(errorMessage(e,tr)||'save outcome unknown')}}
 }
 async function submit(){if(lock.current||generation.current||!visible()||!scopeValid()||unknownProjects.current.has(unknownKey))return;const folders=paths.map(x=>x.path),folder=paths[0],text=idea;if(!name.trim()||!folders.length){setError({message:()=>tr('project.nameFoldersRequired')});return}lock.current=true;setBusy(true);setError('');unknownProjects.current.add(unknownKey);try{const result=await requestOwner(owner,'projects.create',{name:name.trim(),folders,primary_path:folders[0],use:false},'foreground');if(result?.error)throw Error(result.error.message||result.error.detail||String(result.error));const p=result?.project;if(!p||typeof p.id!=='string'||!p.id)throw new LocalizedError('errors.missingProjectId');unknownProjects.current.delete(unknownKey);const project={id:p.id,label:p.name||name.trim(),path:p.primary_path,icon:p.icon||'',color:p.color||'',folder};onCreated(project);if(alive.current){setCreated(project);if(visible()&&scopeValid()){await saveIdea(project,folder,text);if(scopeValid())await refresh(project)}else if(text.trim()){setError({message:()=>tr('project.ideaScopeLost')})}}}catch(e){const unknown=unknownProjects.current.has(unknownKey);if(visible())setError({message:()=>unknown?tr('project.unknownFailure',errorMessage(e,tr)||''): tr('common.creationFailure',errorMessage(e,tr)||tr('errors.unknown'))})}finally{lock.current=false;if(alive.current)setBusy(false)}}
 async function retryIdea(){if(lock.current||!created||!scopeValid())return;lock.current=true;setBusy(true);try{await saveIdea(created,created.folder,idea)}finally{lock.current=false;if(visible())setBusy(false)}}
 async function retryRefresh(){if(lock.current||!created)return;lock.current=true;setBusy(true);setError('');try{await refresh(created)}finally{lock.current=false;if(visible())setBusy(false)}}
 const D=sdk.Dialog,C=sdk.DialogContent,H=sdk.DialogHeader,T=sdk.DialogTitle,Desc=sdk.DialogDescription,F=sdk.DialogFooter,B=sdk.Button,I=sdk.Input,A=sdk.Textarea,G=sdk.Codicon
 return jsxs('div',{children:[jsx(D,{open:true,onOpenChange:open=>{if(!open&&!lock.current)onClose()},children:jsxs(C,{className:'max-w-md',onInteractOutside:e=>e.preventDefault(),children:[jsxs(H,{children:[jsx(T,{children:tr('project.newForOwner',ownerName)}),jsx(Desc,{children:tr('project.createDescription')})]}),jsxs('div',{style:{display:'flex',flexDirection:'column',gap:8},children:[jsx(I,{'aria-label':tr('project.name'),placeholder:tr('project.name'),value:name,disabled:busy||!!created,onChange:e=>setName(e.target.value)}),jsx('span',{children:tr('project.folders')}),...paths.map((item,index)=>jsxs('div',{className:'flex items-center gap-2 rounded-md bg-(--ui-control-hover-background) px-2 py-1 text-[0.75rem]',children:[jsx(G,{name:'folder',size:'0.75rem',className:'shrink-0 text-(--ui-text-tertiary)'}),jsx('span',{className:'min-w-0 flex-1 truncate',title:item.path,children:item.path}),index===0?jsx('span',{className:'shrink-0 text-[0.625rem] uppercase text-(--ui-text-quaternary)',children:tr('common.primary')}):null,jsx(B,{type:'button',variant:'ghost',size:'icon-xs',className:'size-5 shrink-0 text-(--ui-text-quaternary) hover:text-foreground',disabled:busy||!!created,'aria-label':tr('folder.remove',item.path),onClick:()=>setPaths(old=>old.filter(x=>x.path!==item.path)),children:jsx(G,{name:'close',size:'0.75rem'})})]},item.path)),jsx(B,{type:'button',disabled:busy||!!created||!dialogRest||!scopeValid(),onClick:()=>setBrowsing(true),children:tr('folder.browse')}),!dialogRest||scopeLost||!scopeValid()?jsx('small',{children:tr('folder.backendUnavailable')}):null,jsxs('div',{style:{display:'flex',flexDirection:'column',gap:6},children:[jsx('span',{children:tr('project.idea')}),jsx(A,{'aria-label':tr('project.idea'),value:idea,disabled:generating||busy||ideaState==='saved',onChange:e=>setIdea(e.target.value)}),jsx('small',{children:tr('project.ideaCopyHelp')}),jsx(B,{type:'button',disabled:busy||generating||!!created,onClick:generate,children:generating?tr('project.generating'):tr('project.generateIdea')}),jsxs('div',{style:{display:'flex',flexWrap:'wrap',gap:4},children:[...Array.from({length:3},(_,i)=>groups[(round+i)%groups.length]).map(([label,text])=>jsx(B,{type:'button',variant:'ghost',disabled:busy||generating||!!created,onClick:()=>setIdea(text),children:label},label)),jsx(B,{type:'button',variant:'ghost','aria-label':tr('project.refreshIdeas'),onClick:()=>setRound(n=>(n+3)%groups.length),children:jsx(G,{name:'refresh',size:'0.75rem'})})]})]}),created?jsx('div',{children:tr('project.created',created.label,created.id)}):null,ideaState==='failed'?jsx('div',{role:'alert',children:tr('project.ideaSaveFailure',ideaError)}):ideaState==='saved'?jsx('div',{children:tr('project.ideaSaved')}):null,error?jsx('div',{role:'alert',children:localizeError(error)}):null,jsxs(F,{children:[jsx(B,{type:'button',variant:'ghost',disabled:busy,onClick:onClose,children:created?tr('common.close'):tr('common.cancel')}),ideaState==='failed'?jsx(B,{type:'button',disabled:busy||!scopeValid(),onClick:retryIdea,children:tr('project.ideaRetry')}):null,refreshFailed?jsx(B,{type:'button',disabled:busy,onClick:retryRefresh,children:tr('common.retryRefresh')}):!created?jsx(B,{type:'button',disabled:busy||generating||!paths.length||!scopeValid()||unknownProjects.current.has(unknownKey),onClick:submit,children:busy?tr('common.creating'):tr('common.create')}):null]})]})]})}),browsing?jsx(FolderBrowser,{rest:dialogRest,valid:scopeValid,mkdirUnknown,onCancel:()=>setBrowsing(false),onSelect:item=>{if(!scopeValid())return;if(paths.length&&paths[0].rootId!==item.rootId){setError({message:()=>tr('errors.rootChangedDialog')});return}setPaths(old=>old.some(x=>x.path===item.path)?old:[...old,item]);setName(old=>old.trim()||item.path.split('/').filter(Boolean).pop()||old);setBrowsing(false)}}):null]})
}
const projectMaxHeight=220,projectViewportPercent=32.5,projectHeightInset=7.5
const projectDesiredHeight=`clamp(0px, ${projectViewportPercent}vh - ${projectHeightInset}px, ${projectMaxHeight}px)`
const primaryViewportHeight='calc(100vh - 24px)'
// Keep one readable session row above the fixed controls when space allows.
const primaryWithProjectsHeight=`max(min(${152+recentRowHeight}px, ${primaryViewportHeight}), calc(${primaryViewportHeight} - ${projectDesiredHeight}))`
function Launchers({owner,ownerName,isCurrent,getLiveOwner,isLaunching,beginLaunch,onDismiss,onOpened,pending,projectOpen,setProjectOpen,createdProjects,dialogActive,statusDialog,unknownProjects,parentContentRef,rowLayer,rowChanges,refreshRowChanges}){
 const tr=useTranslator()
 const [error,setError]=useState(''),[projectGeneration,setProjectGeneration]=useState(0),[dialogOpen,setDialogOpen]=useState(false),projectTrigger=useRef(null),[projectLayout,setProjectLayout]=useState({side:'bottom'})
 useEffect(()=>{
  const parent=parentContentRef?.current
  if(!projectOpen||!parent)return
  let first=0,second=0
  const update=()=>{
   const r=parentContentRef.current?.getBoundingClientRect()
   if(!r)return
   const {innerWidth:width,innerHeight:height}=window
   const desired=Math.max(0,Math.min(projectMaxHeight,height*projectViewportPercent/100-projectHeightInset))
   const available=Math.max(0,Math.max(r.top,height-r.bottom)-12)
   const room=width-r.right>=r.width+12,horizontal=available<desired&&room,overlay=available<76&&!room
   const side=horizontal?'right':'bottom',verticalLimit=!horizontal&&!overlay&&available<desired?available:undefined
   const sideOffset=overlay?Math.max(0,Math.min(r.top,height-desired))-r.bottom:undefined
   const alignOffset=overlay?Math.max(0,Math.min(r.left,width-r.width-2))-r.left:undefined
   setProjectLayout(old=>old.side===side&&old.verticalLimit===verticalLimit&&old.overlay===overlay&&old.sideOffset===sideOffset&&old.alignOffset===alignOffset?old:{side,verticalLimit,overlay,sideOffset,alignOffset})
  }
  const schedule=()=>{
   if(typeof window.requestAnimationFrame!=='function'){update();return}
   if(first||second)return
   first=window.requestAnimationFrame(()=>{first=0;second=window.requestAnimationFrame(()=>{second=0;update()})})
  }
  schedule()
  window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true)
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null
  observer?.observe(parent,{box:'border-box'})
  return()=>{
   if(first)window.cancelAnimationFrame(first)
   if(second)window.cancelAnimationFrame(second)
   observer?.disconnect()
   window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true)
  }
 },[projectOpen,parentContentRef])
 const dialogAvailable=!!owner&&typeof owner.route==='object'&&!!owner.route&&typeof host.requestProfile==='function'&&['Dialog','DialogContent','DialogHeader','DialogTitle','DialogDescription','DialogFooter','Button','Input','Textarea'].every(k=>!!sdk[k])
 useEffect(()=>()=>{dialogActive.current=false},[dialogActive])
 const route=owner?.route, ownerScope=ownerRouteKey(owner)
 const queryKey=['sessioncrew','projects',...ownerScope,projectGeneration]
 const projectIntent=useRef(0)
 const projects=useQuery({queryKey,queryFn:()=>{const priority=projectIntent.current===projectGeneration?'background':'foreground';projectIntent.current=projectGeneration;return projectData(owner,priority)},enabled:!!owner,retry:false,gcTime:projectRetention})
 const key=JSON.stringify([owner?.connectionId,owner?.name,owner?.route])
 const launchKey=owner&&launchOwnerKey(owner),destination=owner&&launchDestination(owner)
 const launch=pending.current.get(launchKey),busy=!!launch?.inflight
 const unconfirmed=!busy&&launch?.phase==='dispatched'
 const retryable=launch?.phase==='acknowledged'&&launch.destination===destination
 const launchDisabled=busy||unconfirmed||launch?.phase==='acknowledged'&&!retryable
 const unknownKey=JSON.stringify([route?.connectionId,route?.targetProfile])
 const unknownWarning=tr('project.unknownWarning')
 const choices=[...(projects.data?.choices||[])];for(const project of createdProjects.current.get(key)||[])if(!choices.some(p=>p.id===project.id))choices.push(project)
 const rowActions=useProjectRowActions({owner,isCurrent,getLiveOwner,projectOpen,choices,queryKey,key,createdProjects,rowLayer,rowChanges,dialogActive,refreshRowChanges})
 function createProject(){if(!dialogAvailable||dialogActive.current||unknownProjects.current.has(unknownKey))return;dialogActive.current=true;setDialogOpen(true)}
 function closeDialog(){dialogActive.current=false;setDialogOpen(false)}
 function rememberProject(project){const rows=createdProjects.current.get(key)||[];createdProjects.current.set(key,[...rows.filter(x=>x.id!==project.id),{...project,stored:true,copyPath:project.path||''}]);try{Promise.resolve(sdk.queryClient?.invalidateQueries?.({queryKey:queryKey.slice(0,-1),refetchType:'none'})).catch(()=>{})}catch{}if(isCurrent())setProjectGeneration(n=>n+1)}
 async function refreshProjects(){if(sdk.queryClient?.invalidateQueries)await sdk.queryClient.invalidateQueries({queryKey:queryKey.slice(0,-1),refetchType:'none'});if(isCurrent())setProjectGeneration(n=>n+1)}
 async function create(project=null){
  const dispatchOwner=owner&&getLiveOwner(destination)
  if(!dispatchOwner)return
  const record=pending.current.get(launchKey)||{phase:'pre-dispatch',inflight:false,destination}
  if(record.inflight||record.phase==='dispatched'||record.destination!==destination)return
  pending.current.set(launchKey,record);record.inflight=true
  const finishLaunch=beginLaunch();setError('')
  try{
   if(record.phase==='pre-dispatch'){
    if(project&&!project.path)throw new LocalizedError('errors.projectNoPath')
    const params=project?{source:'desktop',cwd:project.path,cwd_explicit:true}:{source:'desktop'}
    assertOwnerConnection(dispatchOwner)
    record.phase='dispatched'
    const result=await host.requestProfile(dispatchOwner.route,'session.create',params,undefined,{spawnPriority:'foreground'})
    if(result?.error)return
    const id=[result?.stored_session_id,result?.session_key,result?.session_id].find(value=>typeof value==='string'&&value.trim())
    if(!id)return
    record.id=id;record.phase='acknowledged'
   }
   const liveOwner=getLiveOwner(record.destination)
   if(!liveOwner)return
   await openOwned(liveOwner,record.id)
   pending.current.delete(launchKey)
   if(getLiveOwner(record.destination))onOpened()
  }catch(e){
   if(record.phase==='pre-dispatch')pending.current.delete(launchKey)
   if(record.phase!=='dispatched'&&getLiveOwner(record.destination))setError({message:()=>record.phase==='acknowledged'?tr('session.createdOpenFailure',record.id,errorMessage(e,tr)||tr('errors.unknown')):tr('common.creationFailure',errorMessage(e,tr)||tr('errors.unknown'))})
  }
  finally{record.inflight=false;finishLaunch()}
 }
 const ellipsis={display:'block',minWidth:0,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}
 const Glyph=sdk.Codicon||'span'
 const renderRow=project=>{
  const label=projectLabelText(project,tr),glyph=project.icon||(project.isAuto?'repo':'folder-library')
  return jsxs('div',{'data-project-row':true,style:{height:32,boxSizing:'border-box',flexShrink:0,display:'flex',alignItems:'center',gap:8,minWidth:0},children:[
   project.color&&!project.icon?jsx('span',{'data-project-icon':'color','aria-hidden':true,style:{width:14,height:14,display:'grid',placeItems:'center',flex:'none'},children:jsx('span',{style:{width:4,height:4,borderRadius:'50%',background:project.color}})}):jsx('span',{'data-project-icon':glyph,'aria-hidden':true,style:{color:project.color||'var(--ui-text-tertiary)',width:14,flex:'none'},children:jsx(Glyph,{name:glyph,size:'0.875rem'})}),
   jsx('div',{style:{minWidth:0,flex:'1 1 auto'},children:jsx('strong',{'data-project-name':true,title:label,style:{...ellipsis,fontSize:12},children:label})}),
   jsxs('div',{style:{display:'flex',alignItems:'center',gap:2,flex:'none'},children:[rowActions.menu(project),jsx('button',{type:'button','data-project-launch':true,disabled:launchDisabled,'aria-label':tr('session.newInProject',label),onClick:()=>create(project),style:projectRowButton,children:jsx(Glyph,{name:'add',size:'0.75rem','aria-hidden':true})})]})
  ]},project.id)
 }
 return jsxs('div',{style:{flexShrink:0},children:[
  rowActions.dialog,dialogOpen?jsx(ProjectDialog,{owner,ownerName,isCurrent,onClose:closeDialog,onCreated:rememberProject,onRefresh:refreshProjects,unknownProjects}):null,
  jsxs('div',{style:s.footer,children:[
   jsx('button',{type:'button',disabled:launchDisabled||!owner,onClick:()=>create(),style:{...s.button,flex:1,minWidth:0},children:retryable?tr('session.retryOpen'):jsxs('span',{style:{display:'inline-flex',alignItems:'center',gap:4},children:[jsx(Glyph,{name:'add',size:'0.75rem','aria-hidden':true}),tr('session.quickCreate')]})}),
   jsxs(Popover,{open:projectOpen,onOpenChange:open=>{if(statusDialog.current)return;if(!open&&isLaunching())onDismiss();else if(open||!dialogActive.current&&!rowLayer.current)setProjectOpen(open)},children:[
    jsx(PopoverTrigger,{asChild:true,children:jsx('span',{'aria-hidden':true,tabIndex:-1,style:{position:'absolute',inset:0,pointerEvents:'none'}})}),
    jsx('button',{ref:projectTrigger,type:'button',disabled:busy||!owner,'aria-expanded':projectOpen,'aria-haspopup':'dialog',onClick:()=>setProjectOpen(!projectOpen),style:{...s.button,flex:1,minWidth:0},children:tr('project.open')}),
    jsxs(PopoverContent,{side:projectLayout.side,align:'start',avoidCollisions:!projectLayout.overlay,sideOffset:projectLayout.sideOffset,alignOffset:projectLayout.alignOffset,onCloseAutoFocus:e=>{e.preventDefault();if(isCurrent())projectTrigger.current?.focus({preventScroll:true})},onFocusOutside:e=>{if(isLaunching())e.preventDefault()},onInteractOutside:e=>{if(dialogActive.current||statusDialog.current||rowLayer.current||parentContentRef?.current?.contains(e.target))e.preventDefault()},style:{...s.bubble,padding:'min(16px, 2vh)',boxSizing:'border-box',maxHeight:projectLayout.verticalLimit===undefined?projectDesiredHeight:`min(${projectDesiredHeight}, ${projectLayout.verticalLimit}px)`,overflow:'hidden'},children:[
     jsxs('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',flexShrink:0,height:30},children:[jsx('strong',{children:tr('project.title')}),jsx('button',{type:'button','aria-label':tr('project.new'),title:unknownProjects.current.has(unknownKey)?tr('project.unknownList'):dialogAvailable?tr('project.newForProfile'):tr('errors.projectUiUnsupported'),disabled:busy||!dialogAvailable||unknownProjects.current.has(unknownKey),onClick:()=>void createProject(),style:{...s.button,border:0},children:jsx(Glyph,{name:'add',size:'0.75rem','aria-hidden':true})})]}),
     unknownProjects.current.has(unknownKey)?jsx('div',{role:'alert',children:unknownWarning,style:{fontSize:12,overflowY:'auto',flexShrink:1}}):null,rowActions.notice,
     projects.isPending&&!choices.length?tr('project.loadingList'):projects.isError&&!choices.length?jsxs('div',{role:'alert',children:[tr('project.loadFailed'),jsx('button',{onClick:()=>setProjectGeneration(n=>n+1),children:tr('project.retry')})]}):!choices.length?tr('project.empty'):jsx(ScrollWithCue,{kind:'project',style:{minHeight:0,maxHeight:96,flex:'0 1 auto'},revision:choices.length,children:choices.map(renderRow)})
    ]})
   ]})
  ]}),unconfirmed||error?jsx('div',{role:'alert',children:unconfirmed?tr('session.createUnconfirmed'):localizeError(error)}):null
 ]})
}
function statusText(value){
 const text=typeof value==='string'?value.replace(/\s+/gu,' ').trim():''
 if(!text) return ''
 const parts=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].map(x=>x.segment):Array.from(text.matchAll(/(?:\P{Mark}\p{Mark}*|\p{Mark}+)(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}])?(?:\u200D(?:\P{Mark}\p{Mark}*)(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}])?)*/gu),x=>x[0])
 return parts.slice(0,28).join('')
}
const quoteStates={working:'working',waiting:'waiting',idle:'idle',online_unobserved:'onlineUnobserved',offline:'offline',unknown:'unknown'}
const quoteStateKeys=Object.keys(quoteStates),quoteRefreshes=5,quoteHistoryLimit=128*quoteStateKeys.length
const quoteKey=(owner,state)=>owner+':quote-v1:'+state
const normalizePhrases=phrases=>[...new Set(phrases.map(statusText).filter(Boolean))]
function storedPhrases(raw,allowList){
 if(raw==null)return []
 if(typeof raw==='string')return normalizePhrases([raw])
 if(allowList&&Array.isArray(raw)&&raw.every(p=>typeof p==='string'))return normalizePhrases(raw)
 throw Error('invalid status quote')
}
const quoteQueues=new WeakMap()
function queueQuote(storage,key,task){
 let queues=quoteQueues.get(storage);if(!queues){queues=new Map();quoteQueues.set(storage,queues)}
 const job=(queues.get(key)||Promise.resolve()).catch(()=>{}).then(task);queues.set(key,job)
 job.finally(()=>{if(queues.get(key)===job)queues.delete(key)}).catch(()=>{})
 return job
}
const quoteEditorAvailable=['Dialog','DialogContent','DialogHeader','DialogTitle','DialogFooter','Button','Input'].every(k=>!!sdk[k])
// Rotation runs on its own clock (quoteRefreshes ticks = one phrase every 30 s), not on status
// refreshes, whose cadence depends on push delivery and the fallback poll.
const quoteTickMs=6000
function ClockedStatusQuote(props){
 const [tick,setTick]=useState(0)
 useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden)setTick(n=>n+1)},quoteTickMs);return()=>clearInterval(timer)},[])
 return jsx(StatusQuote,{...props,statusRefresh:tick})
}
function StatusQuote({storage,ownerKey,status,statusDialog,statusRefresh=0,lastQuotes}){
 const [source,setSource]=useState({storage,generation:0})
 if(source.storage!==storage)setSource({storage,generation:source.generation+1})
 const state=Object.hasOwn(quoteStates,status)?status:'unknown'
 return jsx(StatusQuoteEntry,{storage,ownerKey,state,statusDialog,statusRefresh,lastQuotes},JSON.stringify([ownerKey,source.generation]))
}
function StatusQuoteEntry({storage,ownerKey,state,statusDialog,statusRefresh,lastQuotes}){
 const tr=useTranslator()
 const [rows,setRows]=useState({}),[editor,setEditor]=useState(null),[busy,setBusy]=useState(false)
 const alive=useRef(false),lock=useRef(false),pencil=useRef(null),input=useRef(null),token=useRef(Symbol()),formId=React.useId()
 const releaseDialog=()=>{if(statusDialog.current===token.current)statusDialog.current=null}
 React.useLayoutEffect(()=>{alive.current=true;return()=>{alive.current=false;releaseDialog()}},[statusDialog])
 useEffect(()=>{
  let active=true,legacy
  for(const row of quoteStateKeys){
   const key=quoteKey(ownerKey,row)
   const update=phrases=>{if(active)setRows(current=>({...current,[row]:phrases}))}
   void (async()=>{
    // Wait for an earlier mount's save and read-back before reading that key.
    await quoteQueues.get(storage)?.get(key)?.catch(()=>{})
    if(!active)return
    const raw=await storage.get(key,null)
    if(!active)return
    update(raw==null?await (legacy??=Promise.resolve().then(()=>storage.get(ownerKey,null)).then(raw=>storedPhrases(raw,false))):storedPhrases(raw,true))
   })().catch(()=>update(null))
  }
  return()=>{active=false}
 },[storage,ownerKey])
 const defaultFor=row=>tr('status.'+quoteStates[row]+'Quote')
 const defaultText=defaultFor(state)
 const defaultPhrases=React.useMemo(()=>defaultText.split(', '),[defaultText])
 // Don't draw from the defaults before we know whether this state has a saved list.
 const savedPhrases=rows[state],phrases=savedPhrases===undefined?null:savedPhrases?.length?savedPhrases:defaultPhrases
 const fieldValue=row=>rows[row]?.join(', ')||defaultFor(row)
 function openEditor(){if(statusDialog.current)return;statusDialog.current=token.current;setEditor({drafts:{},failed:[],partial:false})}
 function closeEditor(){releaseDialog();setEditor(null)}
 async function save(){
  if(lock.current||!editor)return
  const changed=quoteStateKeys.filter(row=>rows[row]&&((Object.hasOwn(editor.drafts,row)&&editor.drafts[row]!==fieldValue(row))||editor.failed.includes(row)))
  if(!changed.length){closeEditor();return}
  lock.current=true;setBusy(true)
  const results=await Promise.all(changed.map(async row=>{
   try{
    const key=quoteKey(ownerKey,row),draft=editor.drafts[row]
    const phrases=draft===fieldValue(row)?rows[row]:normalizePhrases(draft.split(','))
    if(!phrases.length&&!rows[row].length&&!editor.failed.includes(row))return {row}
    const payload=phrases.length>1?phrases:phrases[0]??''
    await queueQuote(storage,key,async()=>{await storage.set(key,payload);if(JSON.stringify(await storage.get(key,null))!==JSON.stringify(payload))throw Error('status quote read-back mismatch')})
    return {row,phrases}
   }catch{return {row,phrases:null}}
  }))
  lock.current=false
  if(!alive.current)return
  setBusy(false)
  const saved=results.filter(result=>result.phrases),failed=results.filter(result=>result.phrases===null).map(result=>result.row)
  if(saved.length)setRows(current=>({...current,...Object.fromEntries(saved.map(({row,phrases})=>[row,phrases]))}))
  if(!failed.length){closeEditor();return}
  setEditor({drafts:Object.fromEntries(failed.map(row=>[row,editor.drafts[row]])),failed,partial:editor.partial||saved.length>0})
 }
 const readFailed=quoteStateKeys.some(row=>rows[row]===null),helpId=formId+'-help'
 const isComposing=e=>e.isComposing||e.keyCode===229
 return jsxs('div',{style:{minWidth:0,flexShrink:0},children:[
  jsxs('div',{style:{display:'flex',alignItems:'center',minWidth:0,minHeight:14,paddingRight:recentRowPaddingRight-(recentActionSize-recentChevron.width)/2},children:[
   jsx(RotatingStatusQuote,{state,historyKey:quoteKey(ownerKey,state),lastQuotes,phrases,editorOpen:!!editor,label:tr,statusRefresh}),
   jsx('button',{ref:pencil,'data-status-edit':true,type:'button',disabled:rows[state]===undefined||!quoteEditorAvailable,onClick:openEditor,style:{...s.button,border:0,display:'grid',placeItems:'center',width:recentActionSize,height:recentActionSize,flexShrink:0,padding:0,marginBlock:-4,lineHeight:s.quote.lineHeight},'aria-label':tr('status.editTitle'),'aria-haspopup':'dialog',children:'✎'})
  ]}),
  editor?jsx(sdk.Dialog,{open:true,onOpenChange:open=>{if(!open&&!lock.current)closeEditor()},children:jsxs(sdk.DialogContent,{className:'max-w-md',style:{maxHeight:'calc(100dvh - 24px)'},'aria-describedby':helpId,'data-status-editor':true,
   onEscapeKeyDown:e=>{if(isComposing(e)||lock.current)e.preventDefault()},
   onKeyDown:e=>{if(e.key==='Escape'&&!isComposing(e.nativeEvent)){e.preventDefault();e.stopPropagation();if(!lock.current)closeEditor()}},
   onOpenAutoFocus:e=>{e.preventDefault();input.current?.focus();input.current?.select()},
   onCloseAutoFocus:e=>{e.preventDefault();if(alive.current&&!statusDialog.current)pencil.current?.focus({preventScroll:true})},children:[
    jsxs(sdk.DialogHeader,{children:[jsx(sdk.DialogTitle,{children:tr('status.editTitle')}),jsx('p',{id:helpId,style:{fontSize:12,color:'var(--ui-text-secondary)'},children:tr('status.quoteHelp')})]}),
    jsx('div',{style:{display:'grid',gridTemplateColumns:'max-content minmax(0, 1fr)',alignItems:'center',gap:'6px 12px'},children:quoteStateKeys.map(row=>{
     const id=formId+'-'+row
     return jsxs(React.Fragment,{children:[
      jsx('label',{htmlFor:id,style:{fontSize:13},children:tr('status.'+quoteStates[row])}),
      jsx(sdk.Input,{id,ref:row===state?input:undefined,type:'text',size:'sm','data-status-input':row,readOnly:busy||!rows[row],value:editor.drafts[row]??(rows[row]?fieldValue(row):''),maxLength:512,'aria-invalid':rows[row]===null||editor.failed.includes(row)||undefined,onChange:e=>{const draft=e.target.value;setEditor(current=>({...current,drafts:{...current.drafts,[row]:draft}}))},onKeyDown:e=>{if(e.key==='Enter'&&!isComposing(e.nativeEvent)){e.preventDefault();void save()}}})
     ]},row)
    })}),
    readFailed?jsx('small',{role:'alert',children:tr('status.readFailed')}):null,
    editor.failed.length?jsx('small',{role:'alert',children:[tr('status.saveFailed'),editor.partial?' '+tr('status.savePartial'):'']}):null,
    jsxs(sdk.DialogFooter,{children:[jsx(sdk.Button,{type:'button',variant:'ghost',disabled:busy,onClick:()=>{if(!lock.current)closeEditor()},children:tr('common.cancel')}),jsx(sdk.Button,{'data-status-save':true,type:'button',disabled:busy,onClick:()=>void save(),children:tr('common.save')})]})
   ]})}):readFailed?jsx('small',{role:'alert',children:tr('status.readFailed')}):null
 ]})
}
function RotatingStatusQuote({state,historyKey,lastQuotes,phrases,editorOpen,label,statusRefresh}){
 const [hovered,setHovered]=useState(false),held=editorOpen||hovered
 const [value,setValue]=useState(''),[measured,setMeasured]=useState(null)
 const currentFit=measured?.value===value?measured:null
 const rotation=useRef(null),quoteRef=useRef(null),hover=useRef(false),reflow=useRef(null)
 React.useLayoutEffect(()=>{
  const previous=rotation.current,sameState=previous?.state===state
  // Keep the current phrase during a hold, even if a partial save changed the list.
  const list=held&&sameState&&previous.phrases?previous.phrases:phrases
  const sameList=sameState&&(list===previous.phrases||list&&previous.phrases&&list.length===previous.phrases.length&&list.every((text,i)=>text===previous.phrases[i]))
  const delta=sameList?statusRefresh-previous.statusRefresh:0
  // Discard samples during a hold without losing pre-hold progress.
  const steps=sameList&&delta>=0?previous.steps+(held||previous.held?0:delta):0
  let next=sameState?previous.value:''
  if(!list)next=''
  else if(!list.includes(next)||steps>=quoteRefreshes){
   // A batch crossing multiple thresholds still makes just one visible draw.
   const last=next||lastQuotes.get(historyKey),alternatives=list.filter(text=>text!==last)
   next=alternatives.length>1?alternatives[Math.floor(Math.random()*alternatives.length)]:alternatives[0]??list[0]
  }
  rotation.current={state,phrases:list,statusRefresh,held,steps:steps%quoteRefreshes,value:next}
  if(next!==previous?.value)setValue(next)
 },[state,historyKey,lastQuotes,phrases,held,statusRefresh])
 React.useLayoutEffect(()=>{
  // Remember committed text in this registration only, newest entries last.
  if(!value||rotation.current.value!==value)return
  lastQuotes.delete(historyKey);lastQuotes.set(historyKey,value)
  if(lastQuotes.size>quoteHistoryLimit)lastQuotes.delete(lastQuotes.keys().next().value)
 },[historyKey,lastQuotes,value])
 React.useLayoutEffect(()=>{
  const el=quoteRef.current;if(!value||!el||typeof ResizeObserver!=='function')return
  let fittedWidth=0
  const fit=()=>{
   const ctx=document.createElement('canvas').getContext('2d');if(!ctx)return
   const css=getComputedStyle(el),width=el.clientWidth
   fittedWidth=width
   ctx.font=`${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
   const clipped=ctx.measureText(value).width>width
   let preview=value
   if(clipped){
    const parts=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(value)].map(x=>x.segment):Array.from(value)
    while(parts.length&&ctx.measureText(parts.join('')+'...').width>width)parts.pop()
    preview=parts.join('')+'...'
   }
   setMeasured(current=>current?.value===value&&current.preview===preview&&current.clipped===clipped?current:{value,preview,clipped})
  }
  reflow.current=fit
  // Keep a hovered preview stable on expansion, but refit before narrowing can clip it further.
  const observer=new ResizeObserver(()=>{if(!hover.current||el.clientWidth<fittedWidth)fit()});observer.observe(el);fit()
  return()=>{reflow.current=null;observer.disconnect()}
 },[value])
 return jsxs('span',{ref:quoteRef,'data-status-quote':true,title:currentFit?.clipped?value:undefined,onPointerEnter:()=>{hover.current=true;setHovered(true)},onPointerLeave:()=>{hover.current=false;setHovered(false);reflow.current?.()},style:{...s.quote,textAlign:'left',border:0,background:'transparent',padding:0,minWidth:0,flex:'1 1 auto',position:'relative'},children:[
  jsx('span',{'aria-hidden':true,children:currentFit?.preview??value}),
  jsx('span',{style:{position:'absolute',width:1,height:1,overflow:'hidden',clipPath:'inset(50%)'},children:value?label('status.label',value):null})
 ]})
}
// SessionCrew's own namespace; never depends on Office being mounted.
const STATUS_TTL=15000
const validIdleStart=(value,now)=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value*1000<=now
const recentWork=row=>row?.online===true&&row.state==='working'&&['recent_session_activity','recent_delegated_activity'].includes(row.status_observation)
// Recency and fresh gateway observation are independent. Only zero can
// confirm idle; a positive count can carry history, not confirm a new start.
const railStatus=row=>recentWork(row)?row.status_observation==='recent_session_activity'&&row.shared_gateway_observation==='zero'?'idle':'online_unobserved':officeStatus(row)
const backendIdleStart=row=>recentWork(row)?row.last_session_activity:row.idle_since
const sharedIdleHistory=row=>recentWork(row)?row.shared_gateway_observation==='positive':row?.state==='online_unobserved'&&row.busy===null&&row.idle_since===null&&row.status_observation==='fresh_shared_gateway_no_observed_owner_work'
const ownBusyStatus=(row,status)=>row.active_turn===true||row.waiting===true||status==='working'||status==='waiting'
function oneshotProof(row,sampledAt,now){
 const {observed_at,expires_at}=row.oneshot_activity||{}
 if(row.active_turn!==true||typeof observed_at!=='number'||typeof expires_at!=='number')return null
 const observed=observed_at*1000,expires=expires_at*1000
 if(!Number.isFinite(observed)||!Number.isFinite(expires)||observed<=0||expires<=observed||observed<sampledAt-1000||observed>now+1000)return null
 // Bound validity by the sampled lease, not by a fresh cache delivery. Use
 // the request start for a conservative expiry even with minor clock skew.
 const validUntil=Math.min(expires,sampledAt+expires-observed,sampledAt+STATUS_TTL)
 return now<validUntil?{sampledAt,validUntil}:null
}
function lastActivityEstimate(row,now){
 if(!row?.online||row.active_turn===true||row.waiting===true||!validIdleStart(row.last_session_activity,now))return null
 const shared=row.shared_gateway_observation
 const explicit=row.state==='online_unobserved'&&sharedIdleHistory(row)&&(shared===undefined||shared==='positive')
 const recency=recentWork(row)&&row.status_observation==='recent_session_activity'&&shared==='positive'&&row.idle_since==null
 return explicit||recency?row.last_session_activity:null
}
const fenceAt=(fences,name,at)=>fences.set(name,Math.max(fences.get(name)||0,at))
function partitionRailSnapshot(data){
 const rows=new Map(),invalidOwners=new Map()
 for(const row of data){
  const name=row?.profile
  if(typeof name!=='string'||!name)continue
  if(rows.has(name)||invalidOwners.has(name)){
   rows.delete(name);invalidOwners.set(name,'duplicate')
  }else if(typeof row.online!=='boolean'||typeof row.state!=='string'||!row.state.trim())invalidOwners.set(name,'malformed')
  else rows.set(name,row)
 }
 return {rows,invalidOwners}
}
const emptyRailSnapshot=partitionRailSnapshot([])
const fleetSources=new Map()
function acceptFleetSource(connection,source){
 if(!wireId(source)||fleetSources.has(connection)&&fleetSources.get(connection)!==source)throw Error('unexpected fleet source')
 fleetSources.set(connection,source)
}
function fleetInventoryKey(inventory,connection){
 if(!Array.isArray(inventory))return null
 const routes=inventory.filter(r=>r?.connectionId===connection)
 if(!routes.length||new Set(routes.map(r=>r.profile)).size!==routes.length||routes.some(r=>!wireId(r.profile)||!wireId(r.targetProfile)||!['local','remote'].includes(r.mode)))return null
 return JSON.stringify(routes.map(r=>JSON.stringify([r.profile,r.targetProfile,r.mode])).sort())
}
async function readFleet(rest,path,timeoutMs,connection,check,version3,previousLegacy,confirmV3=(data)=>data,options={method:'GET'}){
 const inventory=()=>scopedInventory(connection).catch(()=>null)
 const focus=()=>host.state.focusedSessionOwner?.get?.()
 const proveFocus=routes=>{const owner=focus();return !owner||owner.connectionId===connection&&routes?.some(r=>r?.connectionId===connection&&r.profile===owner.profile)}
 const validate=data=>{if(!check())throw new LocalizedError('errors.connectionChanged');return data}
 const before=await inventory(),key=fleetInventoryKey(before,connection)
 if(!check()||(!previousLegacy||fleetSources.has(connection))&&focus()?.connectionId&&focus().connectionId!==connection||fleetSources.has(connection)&&(!key||!proveFocus(before)))throw new LocalizedError('errors.connectionChanged')
 const focusMatched=proveFocus(before)
 const data=validate(await rest(path,{...options,timeoutMs}))
 if(version3(data)){
  const after=validate(await inventory())
  if(!key||!focusMatched||fleetInventoryKey(after,connection)!==key||!proveFocus(after))throw new LocalizedError('errors.connectionChanged')
  return confirmV3(data,after.filter(r=>r?.connectionId===connection).map(({connectionId,profile,targetProfile,mode})=>({connectionId,profile,targetProfile,mode})))
 }
 return data
}
// Manual labels never follow or drive the agent's running state.
const builtInLabels=[['in_progress','orange'],['needs_reply','red'],['done','green']].map(([id,color])=>({id,name:null,color}))
const labelColors={red:'var(--ui-red, #e53935)',orange:'var(--ui-orange, var(--ui-accent))',yellow:'var(--ui-yellow, #c08532)',green:'var(--ui-green, var(--ui-accent))',cyan:'var(--ui-cyan, #4c7f8c)',blue:'var(--ui-blue, #0053fd)',purple:'var(--ui-purple, #9e94d5)',pink:'hsl(330 68% 58%)',gray:'var(--ui-text-tertiary, var(--ui-text-secondary))'}
// A newer backend may know more colours.
const labelColor=key=>Object.hasOwn(labelColors,key)?labelColors[key]:'var(--ui-accent)'
const labelName=(tr,{id,name})=>name??tr('session.labels.'+id)
const labelLimit=10,labelNameLimit=16,labelId=/^[a-z0-9][a-z0-9_-]{0,63}$/
const cleanLabelName=name=>[...name.replace(/[\p{Cc}\p{Cs}]/gu,' ').trim()].slice(0,labelNameLimit).join('').trim()
const validLabel=l=>typeof l?.id==='string'&&labelId.test(l.id)&&typeof l.color==='string'&&(l.name===null?builtInLabels.some(b=>b.id===l.id):typeof l.name==='string'&&!!l.name&&cleanLabelName(l.name)===l.name)
// Null means the backend predates editable labels.
const readLabels=list=>Array.isArray(list)?list.filter((l,i)=>validLabel(l)&&list.findIndex(x=>x?.id===l.id&&validLabel(x))===i).slice(0,labelLimit).map(({id,name,color,auto})=>({id,name,color,...(auto===undefined?{}:{auto:auto===true})})):null
// Only a named patch creates; at most one label is automatic.
const patchLabel=(labels,{id,patch})=>!patch?labels.filter(l=>l.id!==id):(labels.some(l=>l.id===id)||!patch.name?labels:[...labels,{id}]).map(l=>l.id===id?{...l,...patch}:patch.auto?{...l,auto:false}:l)
const missingRoute=error=>[404,405].includes(error?.status)||/(?:^\s*|error:\s*)40[45]\b|no such api endpoint|endpoint is likely missing/i.test(error?.message||'')
const validMark=m=>wireId(m?.profile)&&Array.isArray(m.ids)&&m.ids.length>0&&m.ids.every(wireId)&&(m.source===null||typeof m.source==='string')&&(m.label===null||typeof m.label==='string'&&labelId.test(m.label))&&typeof m.unread==='boolean'&&(m.label!==null||m.unread)
const markFields=({profile,ids,source,label,unread})=>({profile,ids,source,label,unread})
// A null profile means the owner is not known here; the backend finds it from the session id alone.
const isMarkOf=(mark,profile,id)=>(profile===null||mark.profile===profile)&&mark.ids.includes(id)
const placeMark=(marks,profile,id,mark)=>[...marks.filter(m=>!isMarkOf(m,profile,id)),...(mark?[mark]:[])]
const patchMark=(marks,{profile,id,source,patch})=>{
 const next={profile,ids:[id],source,label:null,unread:false,...marks.find(m=>isMarkOf(m,profile,id)),...patch}
 return placeMark(marks,profile,id,next.label||next.unread?next:null)
}
// The rail, every composer and the settings page share one overlay and one write queue per scope: a change made in one
// place shows in all of them, and a read started by any of them cannot undo it.
const markStates=new Map(),markChanges={version:0,listeners:new Set()}
const subscribeMarks=fn=>(markChanges.listeners.add(fn),()=>markChanges.listeners.delete(fn))
const marksVersion=()=>markChanges.version
const marksChanged=()=>{markChanges.version++;for(const fn of [...markChanges.listeners])fn()}
function markState(scope){
 if(!markStates.has(scope)){
  if(markStates.size>7)markStates.delete(markStates.keys().next().value)
  markStates.set(scope,{seq:0,settled:[],labels:null,pending:[],edits:[],queue:Promise.resolve(),push:null})
 }
 return markStates.get(scope)
}
function useFocusedSession(){
 const idAtom=host.state.focusedStoredSessionId,ownerAtom=host.state.focusedSessionOwner
 const id=useSyncExternalStore(fn=>idAtom?.subscribe?.(fn)||(()=>{}),()=>idAtom?.get?.()??null,()=>null)
 const owner=useSyncExternalStore(fn=>ownerAtom?.subscribe?.(fn)||(()=>{}),()=>ownerAtom?.get?.()??null,()=>null)
 return [id,owner]
}
function useMarks(rest,{connection,profile,epoch,generation},subscribe){
 const client=typeof sdk.useQueryClient==='function'?sdk.useQueryClient():sdk.queryClient
 useSyncExternalStore(subscribeMarks,marksVersion,marksVersion)
 const state=markState(JSON.stringify([connection,profile,epoch,generation])),queryKey=['sessioncrew','session-marks',connection,profile,epoch,generation]
 const sameScope=()=>matchesGatewayScope(connection,profile,epoch,generation)
 // The write takes the same proof as the read: a chat focused on another connection would receive it.
 const request=(path,options,check,parse)=>readFleet(rest,path,10000,connection,check,()=>true,false,(data,routes)=>{
  const result=data?.version===1?parse(data,routes):null
  if(!result)throw new LocalizedError('errors.responseFormat')
  acceptFleetSource(connection,data.source_id)
  return result
 },options)
 const q=useQuery({queryKey,enabled:!!profile&&typeof rest==='function',retry:false,staleTime:30000,refetchInterval:30000,refetchOnWindowFocus:'always',refetchOnReconnect:'always',queryFn:async({signal}={})=>{
  const started=state.seq
  const {marks,labels,routes}=await request('/session-marks',{method:'GET'},()=>!signal?.aborted&&sameScope(),(data,routes)=>Array.isArray(data.marks)&&{marks:data.marks.filter(validMark).map(markFields),labels:readLabels(data.labels),routes})
  // A write acknowledged while this read was in flight is newer than its answer.
  state.settled=state.settled.filter(write=>write.seq>started)
  return {marks:state.settled.reduce((list,{profile,id,mark})=>placeMark(list,profile,id,mark),marks),labels:state.labels?.seq>started?state.labels.list:labels,routes}
 }})
 useEffect(()=>{
  let off
  try{
   off=subscribe?.('plugin.sessioncrew.marks.changed',event=>{
    // Every mounted reader hears the event; the scope's one timer makes it one refetch.
    if(state.push||event?.connectionId!=null&&event.connectionId!==connection)return
    state.push=setTimeout(()=>{state.push=null;if(sameScope())void client?.invalidateQueries?.({queryKey})},300)
   })
  }catch{/* The host does not expose a usable event subscription. */}
  return()=>{if(typeof off==='function')off()}
 },[subscribe,client,connection,profile,epoch,generation])
 const ready=!!client?.setQueryData&&q.data!==undefined,routes=q.data?.routes,{pending,edits}=state
 const labels=React.useMemo(()=>edits.reduce(patchLabel,q.data?.labels??builtInLabels),[q.data,edits])
 // A mark may still name a label removed elsewhere. Every reader looks the id up in `labels`, so it shows as none.
 const marks=React.useMemo(()=>pending.reduce(patchMark,q.data?.marks??[]),[q.data,pending])
 async function write(overlay,entry,send){
  if(!ready||!sameScope())throw new LocalizedError('errors.connectionChanged')
  state[overlay]=[...state[overlay],entry];marksChanged()
  const job=state.queue.then(send)
  state.queue=job.catch(()=>{})
  try{await job}
  catch(error){void client.invalidateQueries?.({queryKey});throw error}
  finally{state[overlay]=state[overlay].filter(x=>x!==entry);marksChanged()}
 }
 const change=(target,id,source,patch)=>write('pending',{profile:target,id,source,patch},async()=>{
  const {mark,labels}=await request('/session-marks',{method:'POST',body:{session_id:id,...patch}},sameScope,data=>(data.mark===null||validMark(data.mark)&&(target===null||data.mark.profile===target))&&{mark:data.mark&&markFields(data.mark),labels:readLabels(data.labels)})
  if(mark&&!mark.ids.includes(id))mark.ids=[...mark.ids,id]
  state.settled=[...state.settled,{seq:++state.seq,profile:target,id,mark}]
  if(labels)state.labels={seq:state.seq,list:labels}
  client.setQueryData(queryKey,data=>data&&{...data,...(labels?{labels}:{}),marks:placeMark(data.marks,target,id,mark)})
 })
 // A null patch removes the label, on the server from every mark too.
 const editLabel=(id,patch)=>write('edits',{id,patch},async()=>{
  const labels=await request('/session-labels',{method:'POST',body:{id,label:patch}},sameScope,data=>readLabels(data.labels))
  state.labels={seq:++state.seq,list:labels}
  client.setQueryData(queryKey,data=>data&&{...data,labels})
  if(!patch)void client.invalidateQueries?.({queryKey})
 })
 // Reads the live overlay, so a focus change and a row click cannot both clear one mark.
 const latest=()=>state.pending.reduce(patchMark,client?.getQueryData?.(queryKey)?.marks??[])
 const targetOf=owner=>{if(owner?.connectionId!==connection)return null;try{return routeFor(owner.profile,connection,routes).targetProfile}catch{return null}}
 const failed=q.isError&&q.data===undefined,stored=q.data?.labels
 // A backend from before the automatic label sends labels without `auto`; an empty list cannot tell.
 return {ready,failed,outdated:q.data?!stored:failed&&missingRoute(q.error),autoOutdated:!!stored?.length&&stored.every(l=>l.auto===undefined),connection,routes,marks,labels,change,editLabel,latest,targetOf,refresh:()=>void client?.invalidateQueries?.({queryKey})}
}
function useSessionMarks(rest,scope,{showCron,hiddenMessagingSources},subscribe){
 const {ready,connection,routes,marks,labels,change,latest,targetOf,refresh}=useMarks(rest,scope,subscribe)
 const index=React.useMemo(()=>new Map(marks.flatMap(m=>m.ids.map(id=>[JSON.stringify([m.profile,id]),m]))),[marks])
 const visible=m=>m.unread&&(showCron||m.source!=='cron')&&m.source!=='bot_room'&&sourceVisible(m.source,hiddenMessagingSources)
 async function setUnread(target,id,source,unread){
  await change(target,id,source,{unread})
  // Keeps the native list in step. SessionCrew's mark is authoritative, so a failure here is not reported.
  const served=routes.filter(r=>r.targetProfile===target),route=served.find(r=>r.profile===target)??served[0]
  if(route&&typeof sdk.randomUuid==='function')void mutateSession({connectionId:connection,name:route.profile,route},id,'sidebar',{unread}).catch(()=>{})
 }
 async function clearUnread(target,id){const mark=latest().find(m=>isMarkOf(m,target,id));if(mark?.unread)await setUnread(target,id,mark.source,false)}
 const rowTarget=owner=>owner?.route?.targetProfile??targetOf({connectionId:owner?.connectionId,profile:owner?.name})
 const [focusedId,focusedOwner]=useFocusedSession()
 // Only a change of focus reads a session, so marking the focused one unread sticks. The change waits
 // here until marks load: focusing another profile's session also starts a new scope.
 const focusKey=JSON.stringify([focusedOwner?.connectionId??null,focusedOwner?.profile??null,focusedId]),focus=useRef({key:focusKey,id:focusedId,owner:focusedOwner,from:null})
 useEffect(()=>{
  if(focus.current.key!==focusKey)focus.current={key:focusKey,id:focusedId,owner:focusedOwner,from:{id:focus.current.id,owner:focus.current.owner}}
  const {id,owner,from}=focus.current
  if(!from||!ready)return
  focus.current.from=null
  const target=targetOf(owner),mark=target&&latest().find(m=>isMarkOf(m,target,id))
  // Compression renames the focused session without moving the focus.
  if(!mark||targetOf(from.owner)===target&&mark.ids.includes(from.id))return
  void clearUnread(target,id).catch(()=>{})
 },[focusKey,ready,scope.connection,scope.profile,scope.epoch,scope.generation])
 return {ready,labels,clearUnread,refresh,
  find:(owner,id)=>index.get(JSON.stringify([rowTarget(owner),id])),
  hasUnread:target=>marks.some(m=>m.profile===target&&visible(m)),
  canClear:owner=>{const target=rowTarget(owner);return ready&&marks.some(m=>m.profile===target&&m.unread)},
  setLabel:(owner,row,label)=>change(rowTarget(owner),row.id,row.source,{label}),
  markUnread:(owner,row)=>setUnread(rowTarget(owner),row.id,row.source,true),
  clearAll:owner=>{const target=rowTarget(owner);return Promise.all(latest().filter(m=>m.profile===target&&m.unread).map(m=>setUnread(target,m.ids.at(-1),m.source,false)))}}
}
const composerLabelParts=['DropdownMenu','DropdownMenuContent','DropdownMenuItem','DropdownMenuTrigger','Codicon']
// Balances the gap to the host's divider above with the taller empty line of the input below, which the
// row overlaps by the negative margin; only its buttons take the pointer, so the input stays clickable.
const composerLabelRow={display:'flex',alignItems:'center',gap:4,position:'relative',zIndex:1,boxSizing:'border-box',height:26,flex:'none',minWidth:0,margin:'0 2px -3px',padding:'6px 0 0',pointerEvents:'none'}
const composerLabelButton={...labelText,flex:'none',height:20,padding:'0 7px',border:0,borderRadius:6,cursor:'pointer',pointerEvents:'auto',fontSize:11,lineHeight:'20px'}
const tint=(color,percent)=>`color-mix(in srgb, ${color} ${percent}%, transparent)`
// Every label as a toggle, gray until chosen; one menu button when they do not fit side by side.
function ComposerLabels({labels,label,choose}){
 const tr=useTranslator(),strip=useRef(null),compact=useCompact(strip,JSON.stringify(labels.map(l=>[l.id,labelName(tr,l)]))),text=label&&labelName(tr,label)
 const item=(key,text,icon,disabled,act,extra,end)=>jsxs(sdk.DropdownMenuItem,{...extra,disabled,onSelect:()=>act(),children:[icon,text,end]},key)
 return jsx('div',{ref:strip,role:'group','aria-label':tr('session.addLabel'),'data-composer-label':label?.id??'','data-compact':compact||undefined,style:composerLabelRow,children:compact?jsxs(sdk.DropdownMenu,{modal:false,children:[
  jsx(sdk.DropdownMenuTrigger,{asChild:true,children:jsxs('button',{type:'button','aria-label':label?tr('session.currentLabel',text):undefined,style:{...composerLabelButton,background:'transparent',color:label?'var(--ui-text-secondary)':'var(--ui-text-tertiary, var(--ui-text-secondary))'},children:[label?labelDot(labelColor(label.color),7):jsx(sdk.Codicon,{name:'tag',size:'0.75rem','aria-hidden':true}),text??tr('session.addLabel')]})}),
  jsx(sdk.DropdownMenuContent,{side:'top',align:'start','aria-label':tr('session.addLabel'),children:labelItems(tr,item,labels,label?.id,false,(_,next)=>choose(next))})
 ]}):labels.map(l=>{
  const pressed=l.id===label?.id,color=pressed?labelColor(l.color):labelColors.gray
  // The press leaves the focus, and so the caret of a draft, where it is.
  return jsxs('button',{type:'button','data-composer-label-option':l.id,'aria-pressed':pressed,onMouseDown:e=>e.preventDefault(),onClick:()=>choose(pressed?null:l.id),style:{...composerLabelButton,background:tint(color,pressed?20:10),boxShadow:pressed?`inset 0 0 0 1px ${tint(color,50)}`:'none',color:pressed?'var(--ui-text-primary)':'var(--ui-text-secondary)'},children:[labelDot(pressed?color:tint(color,60),7),labelName(tr,l)]},l.id)
 })})
}
// The label of the session this composer belongs to, in the strip above its input.
function ComposerLabel({rest,subscribe}){
 const tr=useTranslator(),id=sdk.useComposerSession().storedSessionId,[focusedId,focusedOwner]=useFocusedSession()
 const {ready,failed,connection,marks,labels,change,targetOf,refresh}=useMarks(rest,useActivityScope(),subscribe)
 // The host names the owner of the focused session only, so keep it for when the focus moves to another chat.
 const known=useRef(null);if(known.current?.id!==id)known.current={id,owner:null}
 if(id&&id===focusedId&&focusedOwner)known.current.owner=focusedOwner
 // Compression gives the open session a new id, which the marks read so far do not list.
 const last=useRef(id);useEffect(()=>{if(last.current===id)return;last.current=id;if(id)refresh()},[id])
 const {owner}=known.current
 if(failed||owner?.connectionId&&owner.connectionId!==connection)return null
 if(ready&&!labels.length)return null
 // Holds the row while a session loads, so the composer does not jump. A new draft has nothing to label.
 if(!id||!ready)return id||focusedId?jsx('div',{'aria-hidden':true,style:composerLabelRow}):null
 const target=owner?targetOf(owner):null,found=marks.filter(m=>isMarkOf(m,target,id)),label=found.length===1?labels.find(l=>l.id===found[0].label):null
 const choose=next=>void change(target,id,null,{label:next}).catch(error=>host.notify?.({kind:'error',message:tr('session.labelFailure',errorMessage(error,tr)||tr('errors.unknown'))}))
 return jsx(ComposerLabels,{labels,label,choose})
}
const statusSources=['gateway','turns','prompts','children','background']
function normalizeStatusEvidence(row,started){
 const coverage=Object.fromEntries(statusSources.map(k=>[k,['ok','partial','unavailable'].includes(row.coverage?.[k])?row.coverage[k]:'unavailable']))
 let intact=statusSources.every(k=>coverage[k]===row.coverage?.[k])
 const facts=(key,scope,parse,maxTtl)=>{
  if(!Array.isArray(row[key])||row[key].length>4096){intact=false;coverage[scope]='unavailable';return []}
  const result=[]
  for(const item of row[key]){
   const fact=parse(item)
   if(!fact||(maxTtl&&!sequence(item.ttl_ms))){intact=false;if(coverage[scope]==='ok')coverage[scope]='partial';continue}
   result.push(maxTtl?{...fact,until:started+Math.min(maxTtl,item.ttl_ms)}:fact)
  }
  return result
 }
 const evidence={evidence_version:3,profile:row.profile,source_id:row.source_id,server_epoch:row.server_epoch,dataset_id:row.dataset_id,started,online:row.online,state:row.state,coverage,
  // null: no recorded activity to date the idle from; undefined: backend predates the field or sent junk.
  last_activity_ms:row.last_activity_ms===null?null:sequence(row.last_activity_ms)?row.last_activity_ms:undefined,
  turns:facts('turns','turns',x=>wireId(x?.sid)&&wireId(x.group)&&['working','starting'].includes(x.phase)?{sid:x.sid,group:x.group,phase:x.phase}:null,120000),
  hands:facts('hands','prompts',x=>wireId(x?.sid)?{sid:x.sid}:null,300000),
  children:facts('children','children',x=>wireId(x?.parent_sid)&&wireId(x.child_sid)&&wireId(x.subagent_hash)&&['working','running','starting','queued','recent'].includes(x.phase)?{sid:x.child_sid,parent:x.parent_sid,phase:x.phase}:null,300000),
  background:facts('background_parents','background',x=>wireId(x)?x:null,0)}
 evidence.authoritative=row.authoritative===true&&intact&&coverage.background!=='unavailable'&&statusSources.every(k=>k==='background'||coverage[k]==='ok')
 return evidence
}
// The row alone decides this render; expired evidence hands the profile back to its owner reads.
const rowDecides=(row,now)=>row?.authoritative===true&&[row.turns,row.hands,row.children].every(facts=>facts.every(x=>x.until>now))
function snapshotReason(q,now,enabled,ttl){
 if(q.isError)return 'requestError'
 if(q.data===undefined)return enabled?'pending':'unavailable'
 if(!Array.isArray(q.data))return 'requestError'
 if(!Number.isFinite(q.dataUpdatedAt)||now-q.dataUpdatedAt>=ttl||q.dataUpdatedAt>now+1000)return 'expired'
 return null
}
function useRailSnapshot(rest,connection,profile,{epoch,generation,gateway},push){
 const ttl=push?PUSH_EVIDENCE_TTL:STATUS_TTL
 const scope=JSON.stringify([connection,profile,epoch,generation]), current=useRef(scope);current.current=scope
 const sameScope=()=>current.current===scope&&matchesGatewayScope(connection,profile,epoch,generation)
 const history=useRef(null);if(history.current?.scope!==scope)history.current={scope,starts:new Map(),idleFences:new Map(),estimateFences:new Map(),oneshotFences:new Map(),statusRefresh:0}
 const statusHistory=history.current
 const [clock,tick]=useState(()=>Date.now())
 const enabled=!!profile&&typeof rest==='function'
 const q=useQuery({queryKey:['sessioncrew','status',connection,profile,epoch,generation,3],enabled,retry:false,staleTime:push?30000:STATUS_TTL,refetchInterval:push?30000:5000,refetchOnWindowFocus:'always',refetchOnReconnect:'always',queryFn:async({signal}={})=>{
 try{
  const sampledAt=Date.now(),isV3=data=>Array.isArray(data)&&data.some(row=>row?.evidence_version===3)
  const data=await readFleet(rest,'/status',10000,connection,()=>!signal?.aborted&&history.current===statusHistory&&sameScope(),isV3,statusHistory.protocol===1)
  if(!Array.isArray(data)||data.length>1000)throw new LocalizedError('errors.statusFormat')
  if(isV3(data)){
   statusHistory.protocol=3
   const source=data[0]?.source_id,server=data[0]?.server_epoch
   if(!wireId(source)||!wireId(server)||data.some(r=>r?.evidence_version!==3||r.source_id!==source||r.server_epoch!==server))throw new LocalizedError('errors.statusFormat')
   acceptFleetSource(connection,source)
   statusHistory.starts.clear();statusHistory.statusRefresh++
   return data.map(row=>wireId(row.profile)&&typeof row.online==='boolean'&&wireId(row.state)&&sequence(row.as_of_ms)&&(row.dataset_id===null||wireId(row.dataset_id))?normalizeStatusEvidence(row,sampledAt):{profile:row.profile,evidence_version:3})
  }
  statusHistory.protocol=data.length?1:statusHistory.protocol??(fleetSources.has(connection)?3:undefined)
  const {rows}=partitionRailSnapshot(data),samples=new Map()
  const starts=history.current.starts,now=Date.now();if(history.current.lastAt&&now-history.current.lastAt>ttl)starts.clear();history.current.lastAt=now
  for(const row of rows.values()){
   const status=railStatus(row),since=backendIdleStart(row)
   const proof=oneshotProof(row,sampledAt,now)
   if(proof&&row.online&&row.waiting!==true&&status!=='idle'&&status!=='waiting')fenceAt(history.current.oneshotFences,row.profile,sampledAt)
   if(row.online&&ownBusyStatus(row,status)){
    fenceAt(history.current.estimateFences,row.profile,sampledAt)
    starts.delete(row.profile)
   }else if(status==='idle'&&validIdleStart(since,now))starts.set(row.profile,{since,sampledAt})
   else if(status!=='online_unobserved'||!sharedIdleHistory(row))starts.delete(row.profile)
   const sample=proof?{...row,oneshotProof:proof}:row
   samples.set(row.profile,status==='idle'?{...sample,idleSampledAt:sampledAt}:sample)
  }
  for(const name of starts.keys())if(!rows.has(name))starts.delete(name)
  // Count successful /status requests (polls and native refetches), not cache writes or clock renders.
  const result=data.map(row=>samples.get(row?.profile)??row)
  statusHistory.statusRefresh++
  return result
 }catch(error){if(!signal?.aborted&&history.current===statusHistory&&sameScope())statusHistory.starts.clear();throw error}
 }})
 useEffect(()=>{
  if(!enabled||gateway!=='open'||typeof host.onEvent!=='function')return
  return host.onEvent('gateway.ready',event=>{
   if((event?.connectionId??null)!==connection||event?.profile!==profile||!sameScope()||!push&&!snapshotReason(q,Date.now(),enabled,ttl))return
   void q.refetch({cancelRefetch:false})
  })
 },[enabled,gateway,scope,push,ttl,q.data,q.dataUpdatedAt,q.isError,q.refetch])
 useEffect(()=>{const update=()=>{if(!document.hidden)tick(Date.now())};const timer=setInterval(update,1000);document.addEventListener('visibilitychange',update);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}},[])
 const {starts,idleFences,estimateFences,oneshotFences}=history.current
 const now=Date.now(),reason=snapshotReason(q,now,enabled,ttl)
 const lastSuccessAt=Array.isArray(q.data)&&q.dataUpdatedAt>0&&q.dataUpdatedAt<=now+1000?q.dataUpdatedAt:null
 const last=React.useMemo(()=>Array.isArray(q.data)?partitionRailSnapshot(q.data):emptyRailSnapshot,[q.data]),snapshot=reason?emptyRailSnapshot:last
 if(reason)starts.clear()
 const rows=new Map()
 for(const [name,row] of snapshot.rows){
  if(row.evidence_version===3){if(now>=row.started&&now-row.started<ttl)rows.set(name,row);continue}
  const status=railStatus(row),since=backendIdleStart(row),start=starts.get(name)
  if(status==='idle'&&validIdleStart(since,now))rows.set(name,{...row,presentationIdleSince:since})
  else if(status==='online_unobserved'&&sharedIdleHistory(row)&&start)rows.set(name,{...row,presentationIdleSince:start.since,idleSampledAt:start.sampledAt,historicalIdle:true})
  else rows.set(name,row)
 }
 // An expired authoritative row waits for the refetch instead of starting owner reads.
 // The scoped query key drops this memory on a scope change; a failed refetch voids it.
 const awaitsRow=name=>!q.isError&&!rows.has(name)&&last.rows.get(name)?.authoritative===true
 const confirmedV3=Array.isArray(q.data)&&q.data.some(r=>r?.evidence_version===3)
 const protocol=confirmedV3?3:statusHistory.protocol??(Array.isArray(q.data)&&q.data.length?1:reason==='pending'?0:null)
 return [{rows,awaitsRow,invalidOwners:snapshot.invalidOwners,reason,lastSuccessAt,protocol,confirmedV3,statusRefresh:statusHistory.statusRefresh},clock,starts,idleFences,estimateFences,oneshotFences]
}
const EMPTY_IDLE='\u0000empty'
// Owner-scoped evidence in, one projection out. Covered A rows override overlapping
// journal facts: v3 has remaining TTL, not an event age that can prove a later open.
function projectEvidence(sample,row,previous,now,unread,statusTTL){
 const decided=rowDecides(row,now);if(decided)sample=null
 const states=Object.create(null),live=freshActivity(sample?.live,now),roster=freshActivity(sample?.roster,now),rpc=new Map((live?.sessions||[]).map(r=>[r.id,r]))
 const turns=row?.turns||[],group=new Map(),ambiguous=new Set(),parentByChild=new Map(),phaseByChild=new Map(),rosterParents=new Map(roster?.parents),childrenByParent=new Map()
 let partial=false
 for(const t of turns){if(t.until<=now){partial=true;continue}if(group.has(t.sid)&&group.get(t.sid)!==t.group)ambiguous.add(t.sid);else group.set(t.sid,t.group)}
 for(const c of row?.children||[]){
  if(c.until<=now){partial=true;continue}
  if(parentByChild.has(c.sid)&&parentByChild.get(c.sid)!==c.parent){parentByChild.set(c.sid,null);partial=true}else parentByChild.set(c.sid,c.parent)
  if(!phaseByChild.has(c.sid)||['working','running'].includes(c.phase))phaseByChild.set(c.sid,c.phase)
 }
 const isChild=sid=>parentByChild.has(sid)
 const groupOf=sid=>group.get(sid)??sid
 for(const [sid,parent] of parentByChild){
  let root=parent,depth=0;const visited=new Set([sid])
  while(root&&isChild(root)&&!visited.has(root)&&depth<16){visited.add(root);root=parentByChild.get(root);depth++}
  if(!root||visited.has(root)||isChild(root)){partial=true;continue}
  if(!childrenByParent.has(root))childrenByParent.set(root,new Set())
  childrenByParent.get(root).add(sid)
 }
 const children=[]
 for(const root of new Set([...childrenByParent.keys(),...rosterParents.keys()])){
  if(isChild(root)){partial=true;continue}
  const hooked=[...(childrenByParent.get(root)||[])].map(id=>{const phase=phaseByChild.get(id);return {id,kind:['queued','starting'].includes(phase)?'queued':'recent',leased:['running','working'].includes(phase)}})
  const resident=rosterParents.get(root)
  if(resident&&hooked.length)partial=true // No shared identity in the roster; do not add both sets.
  for(const child of resident??hooked)children.push({...child,id:JSON.stringify([root,child.id])})
 }
 const childCount=children.length
 const covered=new Map(),blocked=new Set(),working=new Set(),starting=new Set(),idle=new Set(),hands=new Set()
 for(const r of rpc.values()){
  if(isChild(r.id)||ambiguous.has(r.id))continue
  if(live.canonical)covered.set(groupOf(r.id),r.status)
 }
 for(const h of row?.hands||[]){
  const g=groupOf(h.sid)
  if(isChild(h.sid)||covered.has(g))continue
  if(h.until<=now){partial=true;continue}
  if(!ambiguous.has(h.sid)){hands.add(h.sid);blocked.add(g);states[h.sid]='waiting'}
 }
 for(const r of rpc.values()){
  if(isChild(r.id)||ambiguous.has(r.id))continue
  const g=groupOf(r.id)
  if(r.status==='waiting'){hands.add(r.id);blocked.add(g);states[r.id]='waiting'}
  else if(r.status==='idle')idle.add(JSON.stringify([r.id,r.source]))
 }
 const mark=(sid,phase)=>{
  const g=groupOf(sid)
  if(!phase||isChild(sid)||ambiguous.has(sid)||blocked.has(g))return
  if(phase==='working'||phase==='starting'){(phase==='working'?working:starting).add(g);if(states[sid]!=='working')states[sid]=phase}
 }
 for(const r of rpc.values())mark(r.id,r.status)
 for(const t of turns)if(t.until>now&&!covered.has(t.group))mark(t.sid,t.phase)
 const background=[...new Set(row?.background||[])].filter(sid=>!isChild(sid)&&!ambiguous.has(sid))
 for(const sid of background)if(!states[sid])states[sid]='background'
 const availUntil=Math.min((row?.started??0)+statusTTL,...(decided?[]:[activityExpiry(live),activityExpiry(roster)]))
 const waiting=hands.size>0,active=working.size>0||starting.size>0
 // Core retires unviewed idle sessions (and answers [] while retiring), so a
 // complete canonical empty feed is idle only when the hook journal coverage is ok.
 const journalTrusted=statusSources.every(k=>k==='background'||row?.coverage[k]==='ok')
 const scopedIdle=!active&&!waiting&&!background.length&&!childCount&&!partial&&!ambiguous.size&&(decided?row.state==='idle'&&row.online===true:(idle.size>0||rpc.size===0&&journalTrusted)&&live?.canonical&&live.complete&&roster?.complete&&journalTrusted)
 const dataset=row&&JSON.stringify([row.source_id,row.server_epoch,row.dataset_id])
 // An empty-feed idle sample carries a sentinel identity. Continuity holds on any
 // overlap or when either side is empty-anchored; dataset/TTL changes still reset.
 if(scopedIdle&&idle.size===0)idle.add(EMPTY_IDLE)
 // The backend's last activity is the real end of work; it survives hidden windows and reloads.
 // Without any recorded activity (null) the idle has no known start, so it shows no timer.
 const undated=row?.last_activity_ms===null
 const journalIdle=scopedIdle&&sequence(row?.last_activity_ms)&&row.last_activity_ms>0&&row.last_activity_ms<=now?row.last_activity_ms/1000:null
 const idleSince=journalIdle??(scopedIdle&&!undated?(previous?.dataset===dataset&&previous?.idleSince&&now<previous.idleUntil&&(idle.has(EMPTY_IDLE)||previous.idle.has(EMPTY_IDLE)||[...idle].some(x=>previous.idle.has(x)))?previous.idleSince:now/1000):null)
 const waitKey=JSON.stringify([...hands].sort()),waitingSince=waiting?(previous?.waitKey===waitKey?previous.waitingSince:now/1000):null
 const observedOnline=rpc.size>0||row?.coverage.gateway==='ok'&&row.online===true
 const status=active?'working':waiting||background.length?'waiting':scopedIdle?'idle':observedOnline?'online_unobserved':!childCount&&row?.coverage.gateway==='ok'&&row.online===false?'offline':'unknown'
 return {status,states,waiting,waitingSince,waitKey,unread,working:active,runningCount:working.size,children,childCount,idleSince,idleUntil:availUntil,idle,dataset}
}
function officeStatus(row){if(!row)return 'unknown';if(!row.online)return 'offline';if(row.state==='running')return row.busy===true?'working':row.busy===false?'idle':'unknown';return ['working','waiting','idle','online_unobserved','unknown'].includes(row.state)?row.state:'unknown'}
const statusOrder={working:0,waiting:1,idle:2,online_unobserved:3,unknown:4,offline:5}
const statusColor={working:'var(--ui-orange, var(--ui-accent))',waiting:'var(--ui-yellow, var(--ui-accent))',idle:'var(--ui-green, var(--ui-accent))',online_unobserved:'var(--ui-green, var(--ui-accent))',offline:'var(--ui-text-quaternary)',unknown:'var(--ui-stroke-secondary)'}
// Hermes Agent agent/display.py and locales/zh-hant.yaml, commit
// 809bc81571e14ac604d54cb9abbc3db9568b046c; see HERMES-SPINNER-LICENSE.
const faces=['(｡•́︿•̀｡)','(◔_◔)','(¬‿¬)','( •_•)>⌐■-■','(⌐■_■)','(´･_･`)','◉_◉','(°ロ°)','( ˘⌣˘)♡','ヽ(>∀<☆)☆','٩(๑❛ᴗ❛๑)۶','(⊙_⊙)','(¬_¬)','( ͡° ͜ʖ ͡°)','ಠ_ಠ']
function spinnerHash(value){let h=2166136261;for(const c of value)h=Math.imul(h^c.codePointAt(0),16777619);h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);return (h^h>>>16)>>>0}
// Rail-only avatar geometry; the panel header keeps its own s.avatar size.
const avatarSize=40,avatarRing=2.5,avatarRow=avatarSize+3
// A shadow, not an outline: browsers floor outline widths to whole device pixels, so 2.5px would draw as 2px at 1x.
const ringShadow=color=>'0 0 0 '+avatarRing+'px '+color
// Kaisei Tokumin ExtraBold, only the glyphs in bundledLetters, from Google Fonts; see KAISEI-TOKUMIN-LICENSE.
const bundledLetters='春夏秋冬結瑛時紬縁綾千茜律こ鏡胡雛栞常',letterFont='d09GMgABAAAAABpgAA8AAAAAKeAAABoLAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGYFSHGYGYACBTBEICsV0ty8LLgABNgIkAzIEIAWEAgcgFyQYWBtkITPSk1aLBzLVmRjjhv749effz6d3K99fWJm/JwYnRuxERBJInC1PiOnGpIpXZpVb0VjHn++skjq7e3dP8aFsDUF6kyXgwBGA/Bv9Sra7nVQG4nBTTYc6bpjhLKBsVd0Aza27XW19t4s1sQ0cvSBS1kQOWtCfMLBAmzJqWAWI0Rik0YnyEYWVPkA3/51aDSpPNzGNcm0fBvL/f5mz81KaSoDj+/EIC9bs3j9p76f+oc0ONel/U/9QZ2hdcaKyNorSFbgtlVKbkSgOrgsrUJJDPNsNwENjhAuavvplQAC0wYCrYKHLyCqoQEz77NgAvLrHOvvh1dM61IuY/tahVsQMtE4MwQs6DHMxYOGFtZiBxzvS/F07wAZdsADBDAjzCAQeaCIq/QZ7gHQCgIUadecEpgxENcNVe9u72nrbuyZ6OzqHx4YHh86OUqSgiOGS/cq9Kr3QZXbblAONqbGJMBhOYtzOTsng6uAwwOraLPOQEaAFNLKmBkD+9GJIE8JIAMYeY9AD2/QfOSs/NRcpEFbfMSPqToDdSYQUO2iRApA/mq8tB4LKUmOGVoBk+skcwOIqAD8IrTcKCiGkvPRceXqtdVNMs6lrQ1daj8dE/ezjxYDFksXbG4n4ZYvb0pfVd6pK7KBc99bUL88vXug699T8/8jLwzv3/N7zUPlrOrM9dfOPzdc2Z23WbvJd+DXg3RshzEFZ+gmIqoK2y3kYx8qrsbiz3KoQ2lk3Y0M6VwtmIPUDya4iILXmx+t/WgYwbPON1DrqqGtIzEO9RXhK4Ie1Fp6D9pxLT6x9vJ6rMgjUrcrByOcWc1GcvcHYr49NY1ndrc4YlnVw6TE6OZUZ2FYuXhD6JSpDNJpqxWUqm/lliAc4UYK4TOUzVD7FLVN5lUhnb1wk0iq/9yiR9hFplafmU5f2Q3zhKx6nsplfJZJiNJ3gJIVIq/zeKy7yMpV5cvLiMdd9Fx2Vs46KQiSzmcrHKa8oRtMJo0npIZ+IKeIB4l176TTiEvGV7r94nGtegmr6/JU0xa55wmcCcYmCU4ifnydEmAd8QcR8+7s8BqhqXZBUSqhiN2R+n/l9RvXTe84ovb2H3ZAtzRMirub9NhHDafdnaNec/MElqKYYQ03fKicTKqWDLLFrvokhOLWvhHidiHzrjeAKn8D3EVngWsMXM8R3Mc7ir4RrRGyX+QRADuL+ozcOQqlYBkzKlRJpmKNqOBzaSiE+GFDiYXcXrrz9px7GoCLEJQ0+1hpM+fbZrrkHcKwfFSbv9bDbJ2IF8c6EovYsX08O2xfNPT/hE6im6cPv62dl8467brfZ2JhbvJ5TUUt2uHYQOh8X5GTyxbX7fQbV3uqqswCZYG8vzjntTYWNBmuYo9HlRbyp7y0rQXbNE6P0fs/Drs/6F2/pX7xlOF8U946pnOQ67xfUfD61FSUYMMEEkVACRhI7iEgvnjMGNcSHROQ97M7eq/iaUe/sZtmhRCC+txfT7eShsE/E9E83PUkDV7g+RESD+Y2z+Pu8M5lQXSy3Tf5bLGoAW32rW96xn2kz1h7ncbJM/UYXOr1d6yI+MPGz9jhvTIXL7JjwGiLFYL1Awpkug02AfQ8kyWs+If4uUUMOOlBt+YWGUhGXXbYtIpVouKgiu081yFc3/RfMAR7TzpMEcf0xVN/dOaCzCNzAjoZEML/RwK7rxO6MwN0wv82MeUZFtrfsxPpZtYSCqNEhntYFTx33mTEVZ1Ck76iOroxCaFO2ZszBaC5KBko7H39cUJcvX36VQTbpRD8ozAMttFjTm8aTHKos1ffPzB0veT2nyUewzWbmDsCW0PoOWWwVA10gbuJvGDF9y9lK0xMz84TqTru4NOWlS7nTyVNxorq/NJPEJpy5+7csskvb9PkKlriIf8ILHQ3VtPw+W25JJiyS/Y23K6prz56AWL/YFKiYz9qzW/rGHIQMCRsHW51f8qVM2U5cSARBXEOYXCmglkA8/vh9GiVJQoQGzeP/BYj4YvSIXfxr7d6h5/Q+vdkfj9tE2Kper/+IB1R2TPViUoKHD/ohCxtMRcPoWxyqWzs7TrMQ6EdVmjOB+2d19wWx9tW8G1l4cYjGWj9bNpVICACWkspO04KaMT8MbRU4WpID6reZ0XqUze3Q1eovfPCgzJmu7GAMpYHWGm4ASWF7DRmrxlUNI94lYsy8Zcuo7k9V2XTr5l7PeaXdvYsf8A58EVumksVk+cwBkdznGfFgnwxoZALnMFlPZCuVeXpl/H7uQ97Wlk+s4d/yfZ5nc638cxz7VYlDtbeDSmAw2l/3RLnV7blDDadpzKRS0lg/ikUvsiMMhuL334+puHo1a0HcaJuuXaeeHFbqB3xPQzZjfStZtO8iZYosTiY5fuSmGBaIWGtcxSjNHgOZK5APe37B9fsZ5Qd7vWXsEiJsD4QdJUSE2P0/RkIC54de7apvXdevyuZmMy7r+5/dYWA3LVu/uqk8jDVvvJ8DPpuZgu9rqI7geus7+n8gx/OcrfRhvz/rE7F909LGz/hAmrJtBsv1Vz/89ObCZyo7ukzE2RIxpYUV3T111kx/lXhtkwaU8crp5DaFXNHg9G7eIdiLaRDnZKaIrxlzskSqczOKRHyF1XTaLfFT6zSnWZ4yJzz8Dmz1C96B6o3vpundwWDfni5GQSNi57ZnzFSuhDOEa8T1oUfqSZLcZrRNp9/lg7gwSR9f4Zy5R83ntvoTxP6dizX8rd6Fm6GzV6jIwT7iLTvtWf4nfJCZ+WaNrMt+K66uepnPhK9rTMI1tkPQK6vhfTspWyFVq1EPseLpQW0fpZGllf3E/bxvALCRxHmFmz7RxqXQWV5Nte8RRTy0l4gGxpWCzCadhQFb/BTicY6fHC1AP+MBHegHubuyOfpFBJj00ps9n/nj8diJXj3Z7zYUhbbFeHI4zSZZOjlLqN9gQJVNoM5RketDta7wUsHHle5TRPgHG8ZgDHJAEaDMEXTf0z4/xJjwOuVLNNiEdf2ibIqQxWc+mZmTgGVVzqx+sKy5af2NWP+jWwA7r4TPLppKaXCrxfWxYL3dv7XluPgzbDUkwi+u5tmzGDpxgWnKs2cxCWr7gholYnQlxGu5JkAwyUXDxTv/YPCY61Zymt1FdqoND6IgQm6Ee9r19XVKzpqTanh5+HqGwd4eRbVto90Q3lQocD7wL34NsguQiQoUiFEJXtWpopwXDIbVdre0sVxP3NT3Iiu8CEk++F0GFr6FAf0IpI8HwWF4gYh+A/+W04vXBXuFKOlh50wlp+1W3WIi0jKqQru8oneJcO3grrknmkp3OSqR7NDOx4Uk50jEzUaFYvvqVVZuK7s99eTwD/xcXo8R/mG1oeY9eZItkSEp7nv8OK5sOieKEvnkmzdPMu09Pb3t2+g2uq2vr68yUlR2f1Q22R6j+xoYKO5+GFzcdSFo30AEt7e/P7b1ekWTtUdybmDAVLiuVypYWrvsOd2feIZJ+77vV9AJg7qyM9P5zmtbD2uXHLVG9XH7uZ1bzrCxinOs69XxWFyo9fb1qOWe7rTC1tZ6oJ0FzDPjO/v7+yNd2HRRz7kBU+M3iuDVk8zdJ1YWF1Jq2eHD5zjhESIlruEBAtajp7l8oDia5Ym6RjMvUlDnaMIO6nFHG3nu8B5sQZT/DPZPGo/P4/F4/JVTsbUY/u6LBBG+bRMIgPAklnCiUPCzoIyP1MD8OdR8P3rzyi+uK0VZInbOFJb5HjAbD9F89pFv5/Ar93vYUDTMc24HQRBZr7kf6GC/5vKKsfFZhxZMNJ8tHqKjuLBo6GE+18DVBL7COCyO8NsPYnmmHD9HiIrLd3XKMF+2b1cPYHJnyPo9Vy75RI2D43pKIwwFFmPYSLHWD4ZBAGwqU4WVfJfGCwgrFXYZUFjRPGak2He3jzzAJclSP72yAChgIRBrEFyiXX+r7RY8B8GeTkyxqg0RWoR2dSw1C2hlaWdHIR+/03kPgF39fdJxY9quZplibOGJY80rAsueLQ6Nuayfq3fPDl3Hs/ygqDHIA9IPGNzMD3L1XxrAofn1se9vcgyo+QPO8s/LV2UxF68IFILoAKMP/4WPbI2xxbdbcbnmk5OgaMopboJcs1lQwZ+G38Bxc1is8XP9EAs+xztQXGFtZmNIZMpUiMNUMrJ5wM5RP+vccZbNKNxHPqs0682+CtZqGDbFOkrVK3x3FmUe9isEblymhdQfpOQpQ3037WVq/dNGC9thRV1D6+KPHZGHyAyjAkckZEFzo64N/k/AU2AkfZFelRZsMzXeWXG3PL7xxeJtllXDa6KefHlzkGSNhKCmXhPEvfbjnGJXHehNvfkx1gXDrQi074tLzC5RzpAbK3vddS7BPHH5faWwLKM0SZwCM5Z+DC3R1AyUZVwR8N/+Z6lCkYJ/YgQtpS3zgPn71VHQ/apOU2fj7MYCTC2VuKT+PyrmV3VjT6USq4TOojoQLq2eoZC27xMzn9G0iZYd/Plz0sfBXrUye989XCQCf7t9Mirb3svcljDhQNzl5KPxfgTRNCkcK82KFrcKOVxKOvsjdm2htaIqdJzcMG7QjD4F0cqIyl9GRfxNTmeoPyjmS2boLxRUT4l7xL7LZaGvbHvskx5i0NTyl7ScCi0JdCU5UucYU9fkF5BVmBS+hGI6Q8yKoMzAhmmK/FfhJb/2pc8Qw+QlrBljCDUjYKjvKdr6HH+xPNvH7p5xJuuRiPzb70tmi6R1WMvfAg6fK4zjuwB7HSt1PBAxHvDWsxYVC1eQduL7p/3zeNx38RlJ6A8SKhxInCeiI+ivDDcQ7HKdumKoeaRqSoJOlj0/Qpo58AAkWTAKuZwnGOr04vpgPluI5lcnT9RFQxcRxJrfX+GVeS06t/vs5KYK6cygbRW6pMRlQqwL437zdm2Jaarwtj4r3r7fg/J5LAikrX4LUfuxCZ1ZRZlcDz7i/DZBoSXvLfvHSq+6CkM0jxOHm0pujfFvOBR8xIVCJtBv0WL7geaXqH8+G4pa4tuVU5j5mTaTFdSlIr8kqXBKSv4WVVKsopdFlpoT26pLhtWXWyU2kRyejyB5bfGtnZlDf9kcxhPdjuRCayjDWmQ9n2snk1kIE0HTuOIDQ5KiD8c+pddENv3ycljMpILHvFEYbDdcKW9k7TMsDxg2XCDebHMR64lb4RtYMI6vB3amVSTfgA6JiecU3k58jLwBvMRFKEG2ij9GC/XRoZGnGVZPtjCgZE9sasTuRcErCScCYchlPRxNOcgFMde+L4s56b05gdPSPb6wvsdJqqD5MGT3H9+Xe9ScHOv45B12xNVqLTD8pXzpI9smVy6XJ1qbc7OB3TnnS/LN+UctDAafVxOESJyTG/3HvtTAXE0W7cs5I6b/puhAwDBp0bM0r6oOJ2MJYgrRm3Jcjsin1mKb2Zy2gi7V5gpB1h8oJz2wMDOaMxV+2F0vXrfI1+t5gk5F7LLqxDHnpHlfiWZiCSKRuK9XsSxE/c6YrVuv6STFK3CJlrfKI2ctpakVAPoTbf4RqrVZJur1KAtD2NOO1yfOGdJjqCjj5YpetIS2eHJw0wmPbfI5Hp8Dm5Y5P38CbQ6Z7DOheLE2kTXT85/32nGMXQWB9Fzf8ktDaH1ywIfcRocw1LevPKy9pth4rjR7QnS9KkHKY6Mt5tX6uR25+b4rZgRnuvABTl5QUnpo4mzFHRlx5ffWq1wqh5H8veg/7C6XIyXEH+pakAGUyI7TUot05F4mIUInyxRn++k7Z32Y5Z/JIkCrEUM3ucefHjIP9ZNIn9FEH7Xa1b7WteORV43A6adClMtRu0zqDxj8Pn/032rNv+qi7Vz3ep1db552opbLZSPkygRxOj/bf7Tqp08tHAH/b96pmeqG9uocTitellDkyOO64Lk/2So5iGbV0GEJwyPzVKsm7LJcQdC3dsKV6p+rWf2g/8fLccY8DMazZ19tJ355TR/WCsR8UvIfJXWGRI0u8cumyqYj0CM86a6LihbmXcpvVCpVt3aNgliMNEzC/Cu9ZOrY9U3UN0dnHl2KxsgVZmDEyghgePhan2H09js935ACam7f3CsxvgWpEUnfzV3ad8l46YvGL1LYH2WS/lZtIGPPCAvKDO8S4z/ACAaCAACygHXppD/RQvQCRb11J/AQj1DcTuBHiBhdHpsI9QjF7QSxSxwfRuVKNzrSJxv7RN0wfBSG8/1twOulal0aviWvCrwFVjcA3OMVg4KkpwSuFSpP6s3htPp1j7IuJE1WsnS40EFvk3RkDTaz93LZUw2Vhup8XXPB2xG/QPxS5ZuisYuY/dI5k0wkWyqJpMmv6bpBp9WVoXrkNqrVLNgNQrl+V1/5KgdlX/LCeJN8wroXLzUs2Tx/swsNlMnUEmm5ZPni3dLffCSzgXuDbKP/N2vWE3gNzZykmV2S5LzqDt8RSSAiJHiv/+2FZk0f1+KfeXfQNc6vAuGxkWjylr7Bf5Y9XRbfHt4+LzIV0sKHUMiGS8oYs6zRsjgfTdxTfV34OqY2pnArh1vLjoMnytzPHJcN3r1Jstty1fr8krzkUdppikPlY9LNkgp6zRoNm4ex5xuDne/L0gOm0jb+eqeP1wZ4bVpWqs1aIx2jHRs+/OHMX8UU38/F7uicnOXU4rAXRjTPdbUzfkmRLDQBecCjWo/fHrH4KwL/h2idsUnZrTTC1e7YXrZf0cpfP8u8NLbkwJhhC+JayugfGXWOPC2sq8NVZMvSAE6DJ1a1po4HbUdhO06wCEv41AZ97sOofw+H5Kw27nLfNOCRsnl8u6c5ENeDehTeeTTuK7ZDJj0rlRMKw+Rf53eBH8WS9xTzTpLVUXKoRTaFZmokygOKw8+rxqFZN3DJAWDSt6889xi57PMNguGh8aYcc3Ba1C0TAUMjIQhgbXes2W7lMoO0BkjRtMdNj1simW5D0g6c/0sOyHTTBn56iovOC9K2TmY3DJHHpZZ5gtncjWw1aifcHfO+/kmbZPmrqiz30LiNbJTfGjJXWDIi/uy8s2G6vqMnCheMvGS11GGItuHk8S/fv+MpsFbgBnI2+mzUv3Oi50TtXxwN2jUrnSFgiRSGrMYknTlakxKaakdYuSBU8owWf2OshIqA4gDVzXur//GdKUwGSzC3SA0UZB5YyyvMZmChEEuddy+8qTTjoL6uCoF3w3CzlWCdMFv/rxx7w07AHghVFycn1xajjSQPg2yE97wkJK2m7R8+nwttVF8zLyKdXl3xVTgenTgqufBcIN6WuQEkSBDKBRH//igRclDrGBuvBAVHyEJ9YDXmLpAxboBNQp4RLLlvZnqS5kcJKtOfV4WSsYG/vMhV+qtmzX4LzCj4sGCtksvBIJJgAVu/cgfkhxwVldV9cJrXmM0dBiPGVZ9uHZdyhK7d4/6yfDSgxrj/dk5cGkuppRIjLWuSFC0mSJCiXBomkEkksQPNBJfFYmOx8Jw4eb+1c7xMMgghEeccS9nkh0Mf9vbrfTKWHsfEkeGUKYe9om+4hV3ySBTLW+a2OPRbVuiQewxjB6WZ5svkvxXi5dcZudqR1UOtHieSE6G6Hnmdey1t/26hmaux6YMlU8oNOJb8wumm2jE0CL5TsNNZI//H45rYCMrAgBa2iQZxopvZL++rOaO53JVHp/Xx18yITeYNFZa0dy7a5KM2CUjaavg5ShupdKJox4sXLwaFl17uNTUh8mhm5raoSj3Gzow4++PuzU03w+03Xdr26WmibTVDkKQZoX4//OXoLvbIjK+nrc3f8EV3hVLx75j4dItC86yROveEgui4vLodH3t+PIVncsEDccwAT02Cf48cmuTbVaQsiUtJjcoL5/EFoY2rOdM5dEZwco+qqCnfFtC8qWo725FHbvuWN0qvWcbNVI5JbSyKf1yt4U8cbEB36TEVStutCpC17od7ZMeuzhrfGu2a4fTYL7nuxNC4hPTQ3F9NAkMebefz/vyF/kntYb2CJqiPn7kaZVDIM3DOzjfKyN2sKoiq9H8S+9lS7IXnv3OrxTZTciwji3OLsyDaL0kw8Xd9/dRBYd4uzKnnfxSJS8WWx6QzCjY4+1rIymU2cVYfl/dZ/kb9pmCDekPOZuUmVF978pwUf+w59k15vSm9nOauzB6pDomqWOSQ29PXtyh6a/EW1Zb+ffrfGG/sc04qQMu+pKjQtIB0VxFFsITedj1GvbbH2qLwsisIvmhsXWdpavL0xhFN3Wij/oaeiZPq02yujh9twsmluUPoBK9eI9yT2+WBPVQ9avrXcCycbSSHJdIIWXqARn6htm/SnEemfKsHISYHzCo399y8VrW2zwA1o5IJRfcEZucEyX1YZycJ/9J5E/4fwbTNfTePVI3s01tto3wnFKYJzM8KGvvkmX8QCiuAZSsxuhKDY5EjVRfKTIK/cQ2olx/13Hn1fOAh5b0Z5p91K3UK2oTaB2iua7zjO9Mj/z8EqJe6lX8NaZNmQpOiXhLx+H02I+7BE8bgwQgRTaquFD6QRoQYcOANBo2i7a5iTBYRryEAC3shhns0wEVtI2k3zRusmUvgeREBBS4uImGMw4soRKP/4fT5RQxkqF7EgRd8H98YvgDqoYUW7dAgEHLIoUEVOtGAdmihwQua22uGF9rQiTrIkYZYJCMJFVBKgxo0IBttaEIXWuBpWuGJGPSEFp2oQCTa0Ixq5KIGnUS+tQ2tYOEDLyiggHq6eBBikYQIJBxEwpTp1qFrlliBzvuOxg6Wxvqj0IZ29FJX1hkizkIFxQb3nqweNWAJuunoHMQbUYOqa90IdE1lvXlOrgELF4N6dWg4e7UuVMILVWhDC+SINcUaLTxJHylnIV2byaOjU+rmQoXl9QlTEF//GxJfqZe6LbqVdDiidoPUIuolwVAvqXbqJXqOiCVrciAJBZCILCmIFO2u78mLLMiD+JXmOgW/qXY='
// Other characters are downloaded one by one, and only for a client that turned pictures off.
const letterFontCss=letters=>{
 const missing=[...new Set(letters)].filter(c=>cjk.test(c)&&!bundledLetters.includes(c)).sort().join('')
 return (missing?`@import url("https://fonts.googleapis.com/css2?family=Kaisei+Tokumin:wght@800&display=swap&text=${encodeURIComponent(missing)}");`:'')+`@font-face{font-family:"SessionCrew Letter";font-weight:800;src:url(data:font/woff2;base64,${letterFont}) format("woff2")}`
}
// A profile without a picture: opaque, so stacked shadows do not show through.
const letterTile=(size,letter)=>({background:'var(--ui-bg-elevated)',color:'var(--ui-text-secondary)',lineHeight:1,...(cjk.test(letter)?{fontFamily:'"SessionCrew Letter","Kaisei Tokumin",var(--font-sans,system-ui)',fontSize:size*.55,fontWeight:800}:{fontSize:size*.45,fontWeight:600})})
// The pane is exactly wide enough for six stacked shadows (the seventh is fully transparent) plus its margins.
const shadowStep=6,railMargin=12,railWidth=avatarSize+6*shadowStep+railMargin+2+'px'
// Avatars fade out above the footer while more of them are below.
const railFade=32,railFooterHeight=32
const railFadeCss='[data-profile-rail]{mask-image:linear-gradient(#000 calc(100% - var(--sessioncrew-rail-fade,0px)),transparent)}'
function RailScroll({children,style}){
 const ref=useRef(null)
 const measure=()=>{const el=ref.current;if(el)el.style.setProperty('--sessioncrew-rail-fade',Math.max(0,Math.min(railFade,el.scrollHeight-el.clientHeight-el.scrollTop))+'px')}
 useEffect(measure)
 useEffect(()=>{const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;if(ref.current)observer?.observe(ref.current);return()=>observer?.disconnect()},[])
 return jsxs('div',{ref,'data-profile-rail':true,'aria-label':'SessionCrew',onScroll:measure,style,children})
}
const RailItem=({itemRef,children})=>jsx('div',{ref:itemRef,style:{width:'100%',height:avatarRow,flexShrink:0},children})
// Drawn beside the rail, not inside it: the rail's fade mask would clip the bubble away.
function WorkingBubble({items,name,clock,identity}){
 const tr=useTranslator()
 const [pos,setPos]=useState(null)
 useEffect(()=>{
  const update=()=>{const el=items.get(name),rail=el?.closest('[data-profile-rail]'),stack=el?.querySelector('[data-avatar-stack]');if(!el||!rail||!stack)return;const a=el.getBoundingClientRect(),r=rail.getBoundingClientRect(),sr=stack.getBoundingClientRect();const x=Math.min(sr.right,r.right)+6,y=a.top+(avatarRow-25)/2;const visible=a.top>=r.top&&a.bottom<=r.bottom&&x+190<=window.innerWidth&&y>=0&&y+25<=window.innerHeight;setPos(old=>visible?(old?.x===x&&old?.y===y?old:{x,y}):null)}
  const item=items.get(name),rail=item?.closest('[data-profile-rail]');update();rail?.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);const ro=typeof ResizeObserver==='function'?new ResizeObserver(update):null;if(ro&&item)ro.observe(item);if(ro&&rail)ro.observe(rail)
  return()=>{rail?.removeEventListener('scroll',update);window.removeEventListener('resize',update);ro?.disconnect()}
 })
 const [reduced,setReduced]=useState(()=>typeof window!=='undefined'&&!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
 useEffect(()=>{const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');if(!media)return;const update=()=>setReduced(media.matches);update();media.addEventListener?.('change',update);return()=>media.removeEventListener?.('change',update)},[])
 const hash=spinnerHash(identity),words=tr('status.thinkingWords').split(','),faceStep=reduced?0:Math.floor((clock+(hash%2000))/(2200+hash%700)),wordStep=reduced?0:Math.floor((clock+((hash>>>8)%3000))/(3200+(hash>>>12)%1000))
 return pos?jsx('div',{'data-working-bubble':name,'aria-hidden':true,style:{position:'fixed',left:pos.x,top:pos.y,zIndex:30,boxSizing:'border-box',width:190,height:25,display:'flex',alignItems:'center',padding:'0 8px',borderRadius:'9px 0 0 9px',pointerEvents:'none',color:'var(--ui-text-secondary)',fontSize:10,background:'linear-gradient(to right, color-mix(in srgb, var(--ui-bg-elevated) 78%, transparent) 0px, color-mix(in srgb, var(--ui-bg-elevated) 78%, transparent) 72px, transparent 160px)'},children:jsxs('span',{style:{display:'flex',alignItems:'center',gap:5,whiteSpace:'nowrap',maxWidth:'100%'},children:[jsx('span',{style:{fontFamily:'monospace'},children:faces[(hash+faceStep)%faces.length]}),jsx('span',{children:words[((hash>>>8)+wordStep)%words.length]})]})}):null
}
// Radix may clamp its arrow while the real anchor continues moving. Never leave
// that detached arrow near a rounded corner or an anchor outside our own rail.
function GuardedPopover({active,compact,onOpenChange,isLaunching,children}){
 const avatar=useRef(null),content=useRef(null),close=useRef(onOpenChange),geometryClose=useRef(false)
 const [,setContentElement]=useState(null)
 const contentRef=useCallback(node=>{content.current=node;setContentElement(node)},[])
 close.current=onOpenChange
 useEffect(()=>{
  if(!active||compact)return
  const a=avatar.current,c=content.current,rail=a?.closest('[data-profile-rail]')
  if(!a||!c||!rail)return
  let first=0,second=0
  const check=()=>{if(isLaunching())return;const ar=a.getBoundingClientRect(),rr=rail.getBoundingClientRect(),cr=c.getBoundingClientRect();const center=(ar.top+ar.bottom)/2,style=getComputedStyle(c);const top=(parseFloat(style.borderTopLeftRadius)||0)+10,bottom=(parseFloat(style.borderBottomLeftRadius)||0)+10;if(center<rr.top||center>rr.bottom||center-cr.top<top||cr.bottom-center<bottom){geometryClose.current=true;close.current(false)}}
  const schedule=()=>{cancelAnimationFrame(first);cancelAnimationFrame(second);first=requestAnimationFrame(()=>{second=requestAnimationFrame(check)})}
  schedule();rail.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule)
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;observer?.observe(a);observer?.observe(c);observer?.observe(rail)
  return()=>{cancelAnimationFrame(first);cancelAnimationFrame(second);rail.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);observer?.disconnect()}
 })
 return jsxs(Popover,{open:active,onOpenChange,children:children(avatar,contentRef,e=>{if(geometryClose.current){e.preventDefault();geometryClose.current=false}},content)})
}
// Never consume host message.complete: server catch-up can send unmarked history.
// Advance only with continuous root snapshot coverage.
const SNAPSHOT_LEDGER_V3='completion-snapshot-v3'
const completionKinds=['normal','bot_chat','hidden','excluded']
const completionEvent=r=>wireId(r?.turn_hash)&&wireId(r.session_id)&&wireId(r.group)&&wireId(r.session_source)&&completionKinds.includes(r.session_kind)&&r.outcome==='completed'
function validateCompletionV3(data){
 if(!wireId(data.source_id)||!wireId(data.server_epoch)||!Array.isArray(data.profiles)||data.profiles.length>1000)throw new LocalizedError('errors.completionSnapshotFormat')
 const names=new Set()
 const profiles=data.profiles.map(p=>{
  if(!wireId(p?.profile)||names.has(p.profile))throw new LocalizedError('errors.completionSourceFormat')
  names.add(p.profile)
  const unavailable={profile:p.profile,status:'unavailable'}
  if(p.status==='unavailable')return unavailable
  if(!['ok','partial','gap'].includes(p.status)||!wireId(p.dataset_id)||!sequence(p.gap_epoch)||!sequence(p.pruned_through)||!sequence(p.high_water)||p.pruned_through>p.high_water||!Array.isArray(p.rows)||p.rows.length>2000||p.rows.length!==p.high_water-p.pruned_through)return unavailable
  const events=[],hashes=new Set()
  for(const [i,r] of p.rows.entries()){
   if(r?.seq!==p.pruned_through+i+1)return unavailable
   if(r.excluded===true&&Object.keys(r).length===2)continue
   if(!completionEvent(r)||r.excluded!==undefined||hashes.has(r.turn_hash))return unavailable
   hashes.add(r.turn_hash)
   if(!['hidden','excluded'].includes(r.session_kind)&&!['oneshot','bot_room'].includes(r.session_source))events.push({seq:r.seq,hash:r.turn_hash,sid:r.session_id,group:r.group,source:r.session_source,kind:r.session_kind})
  }
  return {profile:p.profile,status:p.status,dataset:p.dataset_id,gap:p.gap_epoch,pruned:p.pruned_through,high:p.high_water,events}
 })
 return {version:3,source_id:data.source_id,server_epoch:data.server_epoch,profiles,
  ...(Object.hasOwn(data,'unread_ledger')?{unreadLedger:parseUnreadLedger(data.unread_ledger,profiles)}:{})}
}
function validUnreadEntry(entry){
 try{
  if(!sequence(entry?.cleared_at_ms)&&entry?.cleared_at_ms!==null||!sequence(entry?.rebuilt_at_ms)&&entry?.rebuilt_at_ms!==null||entry.unread?.length>5000)return false
  checkV3Ledger({version:3,owners:[{...entry,connection:'gateway',source:'gateway'}]},false)
  return entry.unread.every(e=>sequence(e.observed_at_ms))
 }catch{return false}
}
function parseUnreadLedger(ledger,profiles){
 const unavailable={status:'unavailable'}
 if(ledger?.version!==1||ledger.status!=='ok'||!wireId(ledger.ledger_id)||!sequence(ledger.revision)||typeof ledger.capacity!=='boolean'||!Array.isArray(ledger.entries)||ledger.entries.length>profiles.length)return unavailable
 const names=new Set(profiles.map(p=>p.profile));let count=0
 for(const entry of ledger.entries){
  if(!names.delete(entry?.profile)||!['ok','partial','capacity'].includes(entry.status)||!validUnreadEntry(entry))return unavailable
  count+=entry.unread.length
 }
 return count<=5000&&JSON.stringify(ledger).length<=520000?ledger:unavailable
}
const completionOwnerKey=(connection,source,profile)=>JSON.stringify([connection,source,profile])
const completionKey=(entry,event)=>JSON.stringify([entry.dataset,event.seq,event.hash])
class CompletionCapacityError extends Error{}
function checkV3Ledger(value,checkSize=true){
 if(value?.version!==3||!Array.isArray(value.owners))throw Error('invalid v3 completion ledger')
 if(value.owners.length>1000)throw new CompletionCapacityError()
 const owners=new Set();let count=0
 for(const p of value.owners){
  const key=completionOwnerKey(p?.connection,p?.source,p?.profile)
  if(!wireId(p?.connection)||!wireId(p.source)||!wireId(p.profile)||!wireId(p.dataset)||!sequence(p.gap)||!sequence(p.cursor)||!(p.gapFloor===null||sequence(p.gapFloor)&&p.gapFloor<=p.cursor)||!Array.isArray(p.unread)||owners.has(key))throw Error('invalid v3 completion owner')
  owners.add(key);count+=p.unread.length
  let seq=0
  for(const e of p.unread){
   if(!sequence(e?.seq)||e.seq<=seq||e.seq>p.cursor||!wireId(e.hash)||!wireId(e.sid)||!wireId(e.group)||!wireId(e.source)||!['normal','bot_chat'].includes(e.kind))throw Error('invalid v3 completion event')
   seq=e.seq
  }
 }
 if(count>5000||checkSize&&JSON.stringify(value).length>500000)throw new CompletionCapacityError()
 return value
}
async function writeV3Ledger(storage,state,value,check){
 checkV3Ledger(value)
 const serialized=JSON.stringify(value)
 if(!check())return false
 if(serialized!==state.serialized){
  state.writeAttempt=value
  await storage.set(SNAPSHOT_LEDGER_V3,value)
  if(JSON.stringify(await storage.get(SNAPSHOT_LEDGER_V3))!==serialized)throw Error('v3 completion write not verified')
 }
 // Retain the verified storage value as the next operation's base even if a
 // newer RPC superseded presentation during read-back.
 state.writeAttempt=null;state.serialized=serialized;state.durable=value
 if(!check())return false
 state.ledger=value
 return true
}
function useSharedCompletion(rest,connection,scope,sameScope,q,queryClient,queryKey,focus,showCron,showBotChat,hiddenMessagingSources){
 const t=useTranslator(),[,render]=useState(0),ref=useRef(null),latest=useRef(null),mounted=useRef(false)
 if(ref.current?.scope!==scope)ref.current={scope,entries:new Map(),pending:new Set(),revision:-1}
 const state=ref.current,data=q.data?.version===3&&q.data.unreadLedger?q.data:null
 latest.current=data
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 const alive=()=>{
  const active=queryClient?.getQueryData?.(queryKey)??latest.current
  return mounted.current&&ref.current===state&&sameScope()&&!!active?.unreadLedger&&active.source_id===data?.source_id&&active.server_epoch===data?.server_epoch
 }
 const ledger=data?.unreadLedger
 useEffect(()=>{
  if(!data||q.isError||!alive()||queryClient?.getQueryData&&queryClient.getQueryData(queryKey)!==data)return
  if(ledger.status==='ok'){
   if(state.id!==ledger.ledger_id||state.source!==data.source_id||state.epoch!==data.server_epoch){
    state.entries.clear();state.pending.clear();state.revision=-1
   }
   if(ledger.revision<state.revision)return
   const rows=new Map(ledger.entries.map(entry=>[entry.profile,{entry,revision:ledger.revision}]))
   for(const [profile,row] of state.entries)if(row.revision>ledger.revision)rows.set(profile,row)
   state.entries=rows;state.id=ledger.ledger_id;state.source=data.source_id;state.epoch=data.server_epoch
   state.revision=ledger.revision;state.failed=false
  }
  render(n=>n+1)
 },[data,q.dataUpdatedAt,q.isError,state])
 const usable=!!data&&state.source===data.source_id&&state.epoch===data.server_epoch
 const entryFor=profile=>usable?state.entries.get(profile)?.entry:null
 const ownerTarget=(owner,routes=data?.routes)=>{
  if(owner?.connectionId!==connection)return null
  try{
   const route=routeFor(owner.route?.profile??owner.profile??owner.name,connection,routes)
   return canonicalActivityRoute({route,connectionId:connection},routes)&&(!owner.route||owner.route.targetProfile===route.targetProfile)?route.targetProfile:null
  }catch{return null}
 }
 const matches=(e,id)=>e.sid===id||e.group===id
 const identity=(entry,e)=>JSON.stringify([entry.profile,entry.gap,completionKey(entry,e)])
 const pending=(entry,e)=>[...state.pending].some(job=>job.keys.has(identity(entry,e)))
 const target=ownerTarget(focus.currentOwner),focusedId=focus.currentId
 const rows=(profile,id,display=false)=>{
  const entry=entryFor(profile)
  return entry?.unread.filter(e=>(!id||matches(e,id))&&!pending(entry,e)&&(!display||(
   !(profile===target&&matches(e,focusedId))&&(showBotChat||e.kind!=='bot_chat')&&(showCron||e.source!=='cron')&&sourceVisible(e.source,hiddenMessagingSources))))??[]
 }
 const ack=async(profile,events,selected,routeCheck)=>{
  const entry=entryFor(profile)
  if(!entry||!events.length||!alive()||!selected())return
  const ledgerId=state.id,job={keys:new Set(events.map(e=>identity(entry,e)))}
  state.pending.add(job);render(n=>n+1)
  const check=()=>alive()&&state.id===ledgerId&&state.pending.has(job)
  try{
   const routes=await scopedInventory(connection).catch(()=>null)
   const active=queryClient?.getQueryData?.(queryKey)??latest.current
   const authoritative=active?.unreadLedger?.entries?.find(row=>row.profile===profile)
   if(!check()||!selected()||!routeCheck(routes)||active?.unreadLedger?.ledger_id&&active.unreadLedger.ledger_id!==ledgerId||
      authoritative&&(authoritative.dataset!==entry.dataset||authoritative.gap!==entry.gap))return
   const reply=await rest('/completion-read',{method:'POST',timeoutMs:30000,body:{profile,dataset:entry.dataset,gap:entry.gap,events:events.map(({seq,hash})=>({seq,hash}))}})
   if(!check())return
   if(reply?.version!==1||reply.source_id!==data.source_id||reply.server_epoch!==data.server_epoch||reply.ledger_id!==ledgerId||!sequence(reply.revision)||!sequence(reply.removed)||reply.removed>events.length)throw Error('invalid completion read response')
   const next=reply.entry
   if(!(reply.status==='stale'&&next===null&&reply.removed===0)&&!(reply.status==='ok'&&validUnreadEntry(next)&&next.profile===profile&&next.dataset===entry.dataset&&next.gap===entry.gap))throw Error('invalid completion read entry')
   // An older GET can land after a POST. Merge by per-profile revision so
   // that the successful read stays applied without hiding other profiles.
   if(reply.status==='ok'&&reply.revision>=Math.max(state.revision,state.entries.get(profile)?.revision??-1))state.entries.set(profile,{entry:next,revision:reply.revision})
   state.failed=false
   void q.refetch?.({cancelRefetch:false})
  }catch{
   if(check())state.failed=true
  }finally{
   if(state.pending.delete(job)&&alive())render(n=>n+1)
  }
 }
 const focusedEntry=entryFor(target)
 useEffect(()=>{
  if(!focusedId||!focusedEntry||state.failed||ledger?.status!=='ok')return
  void ack(target,rows(target,focusedId),()=>focusedId===focus.id?.get?.()&&ownerTarget(focus.owner?.get?.())===target,routes=>ownerTarget(focus.owner?.get?.(),routes)===target)
 },[target,focusedId,focusedEntry,data,state])
 return {activityFor:()=>null,childMetadataFor:()=>null,coverageReady:usable,covers:profile=>!!entryFor(profile),
  has:profile=>rows(profile,null,true).length>0,
  watermark:(owner,id)=>{const profile=ownerTarget(owner),entry=entryFor(profile);return rows(profile,id,true).map(e=>completionKey(entry,e))},
  ack:async()=>{},
  ackAll:(owner,selected=()=>true)=>{const profile=ownerTarget(owner);return ack(profile,rows(profile),selected,routes=>ownerTarget(owner,routes)===profile)},
  ackSession:(owner,id)=>{const profile=ownerTarget(owner);return ack(profile,rows(profile,id),()=>true,routes=>ownerTarget(owner,routes)===profile)},
  unreadSince:profile=>Math.max(0,...rows(profile,null,true).map(e=>e.observed_at_ms))/1000||null,
  clearedAt:profile=>{const cleared=entryFor(profile)?.cleared_at_ms;return cleared==null?undefined:cleared/1000},
  error:state.failed||ledger?.status==='unavailable'?t('completion.saveFailed'):q.isError?t('completion.unavailable'):ledger?.capacity?t('completion.partial'):[...state.entries.values()].some(r=>r.entry?.rebuilt_at_ms!=null)?t('completion.rebuilt'):(data?.profiles.some(p=>p.status==='unavailable'||p.status==='partial')||ledger?.entries?.some(e=>e.status==='partial'))?t('completion.partial'):null}
}
function useCompletionV3(storage,connection,scope,sameScope,q,queryClient,queryKey,focus,showCron,showBotChat,hiddenMessagingSources){
 const t=useTranslator(),[,render]=useState(0),ref=useRef(null)
 if(ref.current?.scope!==scope)ref.current={scope,ledger:null,source:null,epoch:null,failed:false,partial:false,gap:false,observed:new Map(),cleared:new Map()}
 const state=ref.current,data=q.data?.version===3&&!q.data.unreadLedger?q.data:null,latest=useRef(null)
 latest.current=data
 const current=()=>ref.current===state&&sameScope()
 const alive=()=>current()&&latest.current!==null&&(!queryClient?.getQueryData||queryClient.getQueryData(queryKey)?.version===3)
 const responseCurrent=()=>alive()&&latest.current===data&&(!queryClient?.getQueryData||queryClient.getQueryData(queryKey)===data)
 const routeTarget=(owner,routes)=>{
  if(owner?.connectionId!==connection)return null
  try{const r=routeFor(owner.profile,connection,routes);return canonicalActivityRoute({route:r,connectionId:connection},routes)?r.targetProfile:null}catch{return null}
 }
 const focused=(profile,event,routes)=>{const id=focus.id?.get?.();return (event.sid===id||event.group===id)&&routeTarget(focus.owner?.get?.(),routes)===profile}
 const reportError=error=>{if(current()){state.failed=!(error instanceof CompletionCapacityError);state.full=error instanceof CompletionCapacityError;render(n=>n+1)}}
 useEffect(()=>{
  if(!data||q.isError||q.isFetching)return
  let live=true
  void queueSnapshotStorage(async()=>{
   const check=()=>live&&responseCurrent()
   if(!check())return
   if(!state.durable||state.writeAttempt){
    if(!storage?.get||!storage?.set)throw Error('storage unavailable')
    const saved=await storage.get(SNAPSHOT_LEDGER_V3),ledger=saved===undefined?{version:3,owners:[]}:checkV3Ledger(saved)
    if(!check())return
    state.durable=ledger;state.serialized=saved===undefined?null:JSON.stringify(saved);state.writeAttempt=null
   }
   const owners=new Map(state.durable.owners.map(p=>[completionOwnerKey(p.connection,p.source,p.profile),p]))
   const observed=new Map(state.observed),cleared=new Map(state.cleared)
   let partial=false,gap=state.gap
   for(const p of data.profiles){
    if(p.status==='unavailable'){partial=true;continue}
    if(p.status==='partial')partial=true
    const key=completionOwnerKey(connection,data.source_id,p.profile),prior=owners.get(key)
    if(prior?.dataset===p.dataset&&p.gap<prior.gap){gap=true;continue}
    const sameIdentity=prior?.dataset===p.dataset&&prior?.gap===p.gap
    if(sameIdentity&&p.pruned<=prior.cursor&&p.high<prior.cursor&&(p.status==='partial'||p.status==='gap'&&prior.gapFloor===p.pruned)){partial=true;continue}
    const bySeq=new Map(p.events.map(event=>[event.seq,event]))
    const mismatch=sameIdentity&&prior.unread.some(e=>e.seq>p.pruned&&e.seq<=p.high&&bySeq.get(e.seq)?.hash!==e.hash)
    const sameGap=p.status!=='gap'||prior?.gapFloor===p.pruned&&prior.cursor>p.pruned
    const continuous=sameIdentity&&!mismatch&&sameGap&&prior.cursor>=p.pruned&&prior.cursor<=p.high
    if(!continuous&&(prior||p.status==='gap')){gap=true;cleared.delete(key)}
    const entry={connection,source:data.source_id,profile:p.profile,dataset:p.dataset,gap:p.gap,gapFloor:p.status==='gap'?p.pruned:null,cursor:sameIdentity?Math.max(prior.cursor,p.high):p.high,unread:continuous?prior.unread.slice():[]}
    if(continuous)for(const e of p.events)if(e.seq>prior.cursor&&!focused(p.profile,e,data.routes)){
     entry.unread.push(e);observed.set(completionKey(entry,e),q.dataUpdatedAt/1000)
    }
    owners.set(key,entry)
   }
   if(!await writeV3Ledger(storage,state,{version:3,owners:[...owners.values()]},check))return
   state.source=data.source_id;state.epoch=data.server_epoch;state.routes=data.routes;state.failed=false;state.full=false;state.partial=partial;state.gap=gap;state.cleared=cleared
   state.observed=new Map([...owners.values()].filter(p=>p.connection===connection&&p.source===state.source).flatMap(p=>p.unread.map(e=>{const key=completionKey(p,e);return [key,observed.get(key)]})))
   render(n=>n+1)
  }).catch(reportError)
  return()=>{live=false}
 },[data,q.dataUpdatedAt,q.isError,q.isFetching,state,storage])
 const usable=()=>current()&&!!data&&!!state.source&&data.source_id===state.source
 const entryFor=profile=>{
  if(!usable())return null
  const known=state.ledger?.owners.find(p=>p.connection===connection&&p.source===state.source&&p.profile===profile),sample=data.profiles.find(p=>p.profile===profile)
  if(!known||sample&&sample.status!=='unavailable'&&(sample.dataset!==known.dataset||sample.gap!==known.gap||sample.pruned>known.cursor||sample.status==='ok'&&sample.high<known.cursor||sample.status==='gap'&&sample.pruned!==known.gapFloor))return null
  return known
 }
 const visible=e=>(showBotChat||e.kind!=='bot_chat')&&(showCron||e.source!=='cron')&&sourceVisible(e.source,hiddenMessagingSources)
 const relevant=(entry,id)=>entry?.unread.filter(e=>!id||e.sid===id||e.group===id)??[]
 const ack=async(profile,keys,stillSelected,checkRoutes)=>{
  const captured=entryFor(profile),source=state.source,epoch=state.epoch
  if(!captured||!keys.size||!stillSelected())return
  await queueSnapshotStorage(async()=>{
   if(!alive()||!stillSelected())return
   const inventory=await scopedInventory(connection).catch(()=>null)
   if(!inventory||!checkRoutes(inventory))return
   const entry=state.durable?.owners.find(p=>p.connection===connection&&p.source===source&&p.profile===profile)
   const snapshot=()=>queryClient?.getQueryData?.(queryKey)??latest.current
   const sameDataset=()=>{const p=snapshot()?.profiles.find(r=>r.profile===profile);return !p||p.status==='unavailable'||p.dataset===captured.dataset&&p.gap===captured.gap&&(p.status!=='gap'||p.pruned===captured.gapFloor)&&p.high>=captured.cursor&&p.pruned<=captured.cursor}
   const check=()=>alive()&&state.source===source&&snapshot()?.server_epoch===epoch&&sameDataset()&&entry?.dataset===captured.dataset&&entry?.gap===captured.gap&&stillSelected()
   if(state.writeAttempt||!check())return
   const unread=entry.unread.filter(e=>!keys.has(completionKey(entry,e)))
   if(unread.length===entry.unread.length)return
   if(!await writeV3Ledger(storage,state,{version:3,owners:state.durable.owners.map(p=>p===entry?{...entry,unread}:p)},check))return
   if(entry.unread.some(visible)&&!unread.some(visible))state.cleared.set(completionOwnerKey(connection,source,profile),Date.now()/1000)
   state.failed=false;render(n=>n+1)
  }).catch(reportError)
 }
 const target=routeTarget(focus.currentOwner,state.routes),entry=entryFor(target)
 useEffect(()=>{
  if(!focus.currentId||!entry||state.failed)return
  const keys=new Set(relevant(entry,focus.currentId).map(e=>completionKey(entry,e)))
  void ack(target,keys,()=>focus.currentId===focus.id?.get?.()&&routeTarget(focus.owner?.get?.(),state.routes)===target,inventory=>routeTarget(focus.owner?.get?.(),inventory)===target)
 },[target,focus.currentId,focus.currentOwner,entry,state,state.epoch])
 const ownerTarget=(owner,inventory=state.routes)=>{
  const target=routeTarget({connectionId:owner?.connectionId,profile:owner?.route?.profile??owner?.name},inventory)
  return owner?.route&&owner.route.targetProfile!==target?null:target
 }
 return {activityFor:()=>null,childMetadataFor:()=>null,coverageReady:usable(),covers:profile=>!!entryFor(profile),
  has:profile=>relevant(entryFor(profile)).some(visible),
  watermark:(owner,id)=>relevant(entryFor(ownerTarget(owner)),id).filter(visible).map(e=>completionKey(entryFor(ownerTarget(owner)),e)),
  ack:async()=>{}, // Opening a row is not acknowledgement; the two focus atoms are.
  ackAll:(owner,stillSelected=()=>true)=>{const profile=ownerTarget(owner),entry=entryFor(profile);return ack(profile,new Set(relevant(entry).map(e=>completionKey(entry,e))),stillSelected,inventory=>ownerTarget(owner,inventory)===profile)},
  ackSession:(owner,id)=>{const profile=ownerTarget(owner),entry=entryFor(profile);return ack(profile,new Set(relevant(entry,id).map(e=>completionKey(entry,e))),()=>true,inventory=>ownerTarget(owner,inventory)===profile)},
  unreadSince:profile=>Math.max(0,...relevant(entryFor(profile)).filter(visible).map(e=>state.observed.get(completionKey(entryFor(profile),e))||0))||null,
  clearedAt:profile=>state.cleared.get(completionOwnerKey(connection,state.source,profile)),
  error:state.failed?t('completion.saveFailed'):q.isError?t('completion.unavailable'):state.full?t('completion.partial'):state.gap?t('completion.rebuilt'):state.partial?t('completion.partial'):null}
}
const SNAPSHOT_LEDGER='completion-snapshot-v2'
let snapshotStorageQueue=Promise.resolve()
function queueSnapshotStorage(task){const job=snapshotStorageQueue.then(task);snapshotStorageQueue=job.catch(()=>{});return job}
const pendingCoverage=({database_id,high_water},rows)=>({database_id,high_water,rows:rows.filter(r=>r.status!=='terminal')})
async function writeSnapshotLedger(storage,state,rows,baseline){
 const coverage=baseline?{source:baseline.source,profiles:[...baseline.profiles].map(([owner,p])=>({owner,...p}))}:null
 const value={version:2,rows,coverage},serialized=JSON.stringify(value)
 if(serialized===state.savedSnapshot)return
 await storage.set(SNAPSHOT_LEDGER,value)
 if(JSON.stringify(await storage.get(SNAPSHOT_LEDGER))!==serialized)throw Error('completion storage write was not durable')
 state.savedSnapshot=serialized
}
function validateSnapshot(data){
 const text=x=>typeof x==='string'&&x.length>0&&x.length<=256
 if(!data||data.version!==2||data.source_root!=='default'||!text(data.source_id)||!text(data.server_epoch)||!Array.isArray(data.profiles)||data.profiles.length>1000)throw new LocalizedError('errors.completionSnapshotFormat')
 const names=new Set()
 for(const p of data.profiles){
  if(!p||!text(p.profile)||names.has(p.profile)||!['ok','unavailable'].includes(p.status))throw new LocalizedError('errors.completionSourceFormat')
  names.add(p.profile)
  if(p.status==='unavailable')continue
  if(!text(p.database_id)||!Number.isSafeInteger(p.high_water)||p.high_water<0||typeof p.truncated!=='boolean'||!Array.isArray(p.rows)||p.rows.length>2000)throw new LocalizedError('errors.completionDataFormat')
  const seqs=new Set(),ids=new Set()
  for(const r of p.rows){if(!r||!Number.isSafeInteger(r.seq)||r.seq<1||r.seq>p.high_water||seqs.has(r.seq)||!text(r.admission_id)||ids.has(r.admission_id)||!text(r.session_id)||(r.session_source!=null&&!text(r.session_source))||(r.session_kind!=null&&!text(r.session_kind))||!['queued','started','unknown','terminal'].includes(r.status)||(r.outcome!==null&&typeof r.outcome!=='string')||(r.generation!==null&&(!Number.isSafeInteger(r.generation)||r.generation<1)))throw new LocalizedError('errors.completionEventFormat');seqs.add(r.seq);ids.add(r.admission_id)}
 }
 return data
}
function validStoredLedger(saved){
 try{
  if(!saved||saved.version!==2||!Array.isArray(saved.rows)||saved.rows.length>5000)return false
  const keys=new Set(),text=x=>typeof x==='string'&&x.length>0&&x.length<=256
  for(const x of saved.rows){
   if(!x||typeof x.key!=='string'||!text(x.owner)||!text(x.session)||!text(x.database)||typeof x.connection!=='string'||typeof x.source!=='string'||(x.session_source!=null&&!text(x.session_source))||(x.last_known_session_source!=null&&!text(x.last_known_session_source))||(x.session_kind!=null&&!text(x.session_kind))||(x.session_source_conflict!=null&&typeof x.session_source_conflict!=='boolean')||typeof x.read!=='boolean'||keys.has(x.key))return false
   const source=JSON.parse(x.source),key=JSON.parse(x.key)
   if(!Array.isArray(source)||source.length!==3||!(source[0]===null||text(source[0]))||!text(source[1])||!text(source[2])||JSON.stringify(source)!==x.source||JSON.stringify(source[0])!==x.connection||!Array.isArray(key)||key.length!==5||key[0]!==x.source||key[1]!==x.owner||key[2]!==x.database||key[3]!==x.session||!text(key[4])||JSON.stringify(key)!==x.key)return false
   keys.add(x.key)
  }
  if(saved.coverage!=null){const c=saved.coverage,source=JSON.parse(c.source);if(!Array.isArray(source)||source.length!==3||!Array.isArray(c.profiles))return false;validateSnapshot({version:2,source_root:'default',source_id:source[1],server_epoch:source[2],profiles:c.profiles.map(p=>({profile:p.owner,status:'ok',database_id:p.database_id,high_water:p.high_water,truncated:false,rows:p.rows}))})}
  return true
 }catch{return false}
}
function sameSnapshotDataset(a,b){try{const x=JSON.parse(a),y=JSON.parse(b);return x[0]===y[0]&&x[1]===y[1]}catch{return false}}
function restoreSnapshotLedger(state,saved){
 state.savedSnapshot=null
 state.rows=saved?.rows||[]
 state.known=null
 if(!saved?.coverage){state.savedSnapshot=JSON.stringify(saved);return}
 const {source,profiles}=saved.coverage,terminalSources=new Map()
 for(const p of profiles)for(const r of p.rows)if(r.status==='terminal'&&r.session_source)terminalSources.set(JSON.stringify([p.owner,p.database_id,r.session_id,r.admission_id]),r.session_source)
 if(terminalSources.size){
  // Fold legacy terminal source evidence into matching ledger entries before dropping it.
  state.rows=state.rows.map(x=>{
   if(!sameSnapshotDataset(x.source,source))return x
   const previous=terminalSources.get(JSON.stringify(JSON.parse(x.key).slice(1)))
   if(!previous)return x
   const conflict=!!x.session_source_conflict||[x.session_source,x.last_known_session_source].some(s=>s&&s!==previous)
   return {...x,session_source:conflict?null:x.session_source,last_known_session_source:x.last_known_session_source??x.session_source??previous,session_source_conflict:conflict}
  })
 }
 state.known={source,profiles:new Map(profiles.map(p=>[p.owner,pendingCoverage(p,p.rows)]))}
 if(profiles.every(p=>p.rows.every(r=>r.status!=='terminal')))state.savedSnapshot=JSON.stringify(saved)
}
// Backend presentation class: 'bot_chat' (canonical Bot Chat lineage) or 'hidden' (group-chat plumbing).
const sessionKind=k=>k==='bot_chat'||k==='hidden'?k:null
function useCompletion(storage,rest,{connection,profile,epoch:activation,generation:scopeGeneration,gateway},showCron,hiddenMessagingSources,preferences,showBotChat,push){
 const tr=useTranslator()
 const focusIdAtom=host.state.focusedStoredSessionId,focusOwnerAtom=host.state.focusedSessionOwner
 const focusedId=useSyncExternalStore(fn=>focusIdAtom?.subscribe?.(fn)||(()=>{}),()=>focusIdAtom?.get?.()??null,()=>null)
 const focusedOwner=useSyncExternalStore(fn=>focusOwnerAtom?.subscribe?.(fn)||(()=>{}),()=>focusOwnerAtom?.get?.()??null,()=>null)
 const focusedMatches=(owner,id)=>{const current=focusOwnerAtom?.get?.();return !!current&&typeof current.connectionId==='string'&&current.connectionId===connection&&current.profile===owner&&focusIdAtom?.get?.()===id}
 const [generation,retry]=useState(0),[,render]=useState(0),ref=useRef(null)
 const scope=JSON.stringify([connection,profile,activation,scopeGeneration,generation])
 if(!ref.current||ref.current.scope!==scope)ref.current={scope,ready:false,failed:false,baseline:null,known:null,gap:false,rows:[],observed:new Map(),cleared:new Map(),queue:Promise.resolve()}
 const state=ref.current,sameScope=()=>ref.current===state&&matchesGatewayScope(connection,profile,activation,scopeGeneration)
 const snapshotKey=['sessioncrew','completion-snapshot',connection,profile,activation,generation,scopeGeneration,3]
 const q=useQuery({queryKey:snapshotKey,enabled:!!profile&&typeof rest==='function',retry:count=>count<2&&sameScope(),retryDelay:attempt=>1000*2**attempt,staleTime:push?60000:0,refetchOnWindowFocus:'always',refetchOnReconnect:'always',refetchInterval:state.shared?30000:push?60000:15000,queryFn:async({signal}={})=>{
  const data=await readFleet(rest,'/completion-snapshot',30000,connection,()=>!signal?.aborted&&sameScope(),data=>data?.version===3,state.protocol===2,(data,routes)=>{
   const snapshot=validateCompletionV3(data)
   acceptFleetSource(connection,snapshot.source_id)
   return {...snapshot,routes}
  })
  state.protocol=data?.version;state.shared=!!data?.unreadLedger
  return data?.version===3?data:validateSnapshot(data)
 }})
 useEffect(()=>{
  if(!profile||typeof rest!=='function'||gateway!=='open'||typeof host.onEvent!=='function')return
  return host.onEvent('gateway.ready',event=>{
   if((event?.connectionId??null)===connection&&event?.profile===profile&&sameScope())void q.refetch({cancelRefetch:false})
  })
 },[profile,rest,gateway,state,q.refetch])
 const queryClient=typeof sdk.useQueryClient==='function'?sdk.useQueryClient():null
 const focus={id:focusIdAtom,owner:focusOwnerAtom,currentId:focusedId,currentOwner:focusedOwner}
 const v3=useCompletionV3(storage,connection,JSON.stringify([connection,profile,activation,scopeGeneration]),()=>matchesGatewayScope(connection,profile,activation,scopeGeneration),q,queryClient,snapshotKey,focus,showCron,showBotChat,hiddenMessagingSources)
 const shared=useSharedCompletion(rest,connection,scope,sameScope,q,queryClient,snapshotKey,focus,showCron,showBotChat,hiddenMessagingSources)
 const observedSources=data=>(data?.profiles||[]).flatMap(p=>data.version===3?p.events?.map(e=>e.source)??[]:p.status==='ok'?p.rows.map(r=>r.session_source):[])
 const observed=JSON.stringify(q.isError||q.fetchFailureCount?[]:observedSources(q.data))
 useEffect(()=>{const cache=queryClient?.getQueryCache();let live=true
  const update=()=>{if(!live||!sameScope())return;const recent=cache?.findAll({queryKey:['sessioncrew','recent',connection,profile,activation,scopeGeneration]})||[],snapshot=cache?.find({queryKey:snapshotKey,exact:true});const snapshotSources=cache?(snapshot?.state.status==='success'&&!snapshot.state.fetchFailureCount?observedSources(snapshot.state.data):[]):JSON.parse(observed);const sources=[...snapshotSources,...recent.flatMap(query=>query.state.status==='success'&&!query.state.fetchFailureCount?(query.state.data?.rows||[]).map(row=>row.source):[])];preferences.observe([...new Set(sources.filter(s=>messagingSources.has(s)))].sort())}
  update();const unsubscribe=cache?.subscribe(update);return()=>{live=false;unsubscribe?.()}
 },[preferences,observed,state,queryClient])
 useEffect(()=>{let live=true
  if(q.data?.version!==2)return
  state.queue=queueSnapshotStorage(async()=>{if(!storage?.get||!storage?.set)throw Error('storage unavailable');const saved=await storage.get(SNAPSHOT_LEDGER);if(saved!==undefined&&!validStoredLedger(saved))throw Error('invalid ledger');if(!live||ref.current!==state)return;restoreSnapshotLedger(state,saved);state.ready=true;render(n=>n+1)}).catch(()=>{if(live&&ref.current===state){state.failed=true;render(n=>n+1)}})
  return()=>{live=false}
 },[storage,state,q.data?.version])
 useEffect(()=>{
  if(q.isError||q.data?.version!==2){state.baseline=null;return}
  if(q.isFetching)return
  const data=q.data,completionObservation={since:q.dataUpdatedAt/1000,generation:activityScope.generation}
  state.queue=queueSnapshotStorage(async()=>{
   if(state.protocol===3||state.failed||!state.ready||!sameScope())return
   const source=JSON.stringify([connection??null,data.source_id,data.server_epoch]),old=state.baseline
   if(old&&old.source!==source)state.gap=false
   let rows=state.rows.slice();const observed=new Map(state.observed)
   const next=new Map(),known=state.known&&sameSnapshotDataset(state.known.source,source)?new Map(state.known.profiles):new Map()
   let partial=false
   for(const p of data.profiles){
    if(p.status!=='ok'){partial=true;continue}
    const before=old?.source===source?old.profiles.get(p.profile):null
    const reference=before||known.get(p.profile)
    const sameHistory=reference&&reference.database_id===p.database_id&&p.high_water>=reference.high_water
    if(p.truncated){
     const minSeq=Math.min(...p.rows.map(r=>r.seq))
     if(!p.rows.some(r=>r.seq===p.high_water)||(sameHistory&&(minSeq>reference.high_water+1||reference.rows.some(r=>r.seq<minSeq)))){partial=true;continue}
    }
    const prior=reference?new Map(reference.rows.map(r=>[r.admission_id,r])):new Map()
    const now=new Map(p.rows.map(r=>[r.admission_id,r]))
    const consistent=sameHistory&&reference.rows.every(r=>{const n=now.get(r.admission_id);return n&&n.seq===r.seq&&n.session_id===r.session_id})
    if(!consistent){
     if(reference){state.gap=true;rows=rows.filter(x=>!sameSnapshotDataset(x.source,source)||x.owner!==p.profile)}
     else rows=rows.filter(x=>{if(!sameSnapshotDataset(x.source,source)||x.owner!==p.profile)return true;const r=now.get(JSON.parse(x.key)[4]);return x.database===p.database_id&&r?.session_id===x.session&&r.status==='terminal'&&r.outcome==='completed'})
    }
    // Dataset identity is not the session source. Only matching owner/database
    // evidence can classify a ledger row; disagreements stay unknown.
    rows=rows.map(x=>{if(!sameSnapshotDataset(x.source,source)||x.owner!==p.profile||x.database!==p.database_id)return x;const id=JSON.parse(x.key)[4],r=now.get(id),previous=prior.get(id);if(!r||r.session_id!==x.session)return x;const s=r.session_source??null,known=[x.last_known_session_source,x.session_source,previous?.session_source,s].filter(Boolean),conflict=!!x.session_source_conflict||new Set(known).size>1;const kind=sessionKind(r.session_kind)??x.session_kind??null;return {...x,session_source:conflict?null:s,last_known_session_source:s??previous?.session_source??x.session_source??x.last_known_session_source??null,session_source_conflict:conflict,...(kind?{session_kind:kind}:{})}})
    if(before&&consistent)for(const r of p.rows){const previous=prior.get(r.admission_id);const becameComplete=r.status==='terminal'&&r.outcome==='completed'&&(previous||r.seq>reference.high_water);if(!becameComplete)continue;const key=JSON.stringify([source,p.profile,p.database_id,r.session_id,r.admission_id]);const conflict=!!(r.session_source&&previous?.session_source&&r.session_source!==previous.session_source);if(!rows.some(x=>sameSnapshotDataset(x.source,source)&&x.owner===p.profile&&x.database===p.database_id&&JSON.parse(x.key)[4]===r.admission_id)){
     const read=focusedMatches(p.profile,r.session_id)
     rows.push({key,connection:JSON.stringify(connection??null),source,owner:p.profile,database:p.database_id,session:r.session_id,session_source:conflict?null:r.session_source??null,last_known_session_source:r.session_source??previous?.session_source??null,session_source_conflict:conflict,...(sessionKind(r.session_kind)?{session_kind:sessionKind(r.session_kind)}:{}),read})
     if(!read&&!conflict)observed.set(key,completionObservation)
    }}
    // Untracked rows at or below the watermark are historical, not new pending work.
    const coverage=pendingCoverage(p,consistent?p.rows.filter(r=>prior.has(r.admission_id)||r.seq>reference.high_water):p.rows)
    next.set(p.profile,coverage);known.set(p.profile,coverage)
   }
   if(rows.length>5000)throw Error('completion ledger full')
   const baseline={source,profiles:next},knownCoverage={source,profiles:known}
   await writeSnapshotLedger(storage,state,rows,knownCoverage)
   if(ref.current!==state)return
   state.observed=new Map(rows.filter(x=>!x.read&&x.source===source&&observed.has(x.key)).map(x=>[x.key,observed.get(x.key)]))
   state.rows=rows;state.baseline=baseline;state.known=knownCoverage;state.partial=partial;render(n=>n+1)
  }).catch(()=>{if(ref.current===state){state.failed=true;state.baseline=null;render(n=>n+1)}})
 },[q.data,q.dataUpdatedAt,q.isError,q.isFetching,state,storage,connection])
 state.queryError=q.isError
 const usable=()=>ref.current===state&&state.protocol!==3&&state.ready&&!state.failed&&!!state.baseline&&!state.queryError&&!!profile&&sameScope()
 const matches=(x,owner,id)=>sameSnapshotDataset(x.source,state.baseline?.source)&&x.database===state.baseline?.profiles.get(owner?.name)?.database_id&&x.connection===JSON.stringify(owner?.connectionId??null)&&x.owner===owner?.name&&x.session===id&&!x.read
 // Record only a durable acknowledgement of the last presentation-relevant
 // unread event. Background suppression and waiting hands never alter ledger
 // relevance; a future settings change is not itself an acknowledgement.
 // Kind is lineage identity, not source evidence: it applies even when sources disagree. Legacy rows
 // without a kind keep source-only behaviour; group-chat rooms (source bot_room) never dot.
 const visible=x=>x.session_kind!=='hidden'&&(showBotChat||x.session_kind!=='bot_chat')&&(x.session_source_conflict===true||(x.session_source!=='oneshot'&&x.session_source!=='bot_room'&&(showCron||x.session_source!=='cron')&&sourceVisible(x.session_source,hiddenMessagingSources)))
 state.visible=visible
 const clearKey=owner=>JSON.stringify([state.baseline?.source,owner.name,state.baseline?.profiles.get(owner.name)?.database_id])
 const commitAck=async(owner,rows)=>{
  const relevant=x=>covered(x,owner)&&state.visible(x),readKeys=new Set(rows.filter(x=>x.read).map(x=>x.key))
  const changed=state.rows.some(x=>relevant(x)&&readKeys.has(x.key))
  const last=changed&&!rows.some(relevant),key=clearKey(owner)
  await writeSnapshotLedger(storage,state,rows,state.known)
  if(ref.current===state){if(last&&usable()&&key===clearKey(owner))state.cleared.set(key,Date.now()/1000);state.rows=rows;render(n=>n+1)}
 }
 useEffect(()=>{
  if(!usable()||!focusedOwner||!focusedId||!focusedMatches(focusedOwner.profile,focusedId))return
  const owner={name:focusedOwner.profile,connectionId:focusedOwner.connectionId}
  const keys=new Set(state.rows.filter(x=>matches(x,owner,focusedId)).map(x=>x.key))
  if(!keys.size)return
  state.queue=queueSnapshotStorage(async()=>{
   if(!usable()||!focusedMatches(owner.name,focusedId))return
   const rows=state.rows.map(x=>keys.has(x.key)&&matches(x,owner,focusedId)?{...x,read:true}:x)
   await commitAck(owner,rows)
  }).catch(()=>{if(ref.current===state){state.failed=true;render(n=>n+1)}})
 },[focusedId,focusedOwner,state,state.rows,state.baseline,q.isError,storage])
 const activityFor=name=>{
  if(!profile||q.isError||!Array.isArray(q.data?.profiles)||!sameScope())return null
  const a=q.data.profiles.find(p=>p.profile===name)?.activity
  if(!a||a.version!==1||a.coverage!=='observed'||a.definition!=='native active-turn lease'||!Number.isSafeInteger(a.observed_active_count)||a.observed_active_count<0||typeof a.observed_child_active!=='boolean'||!Number.isFinite(a.observed_at)||!Array.isArray(a.unknown_reasons)||!a.unknown_reasons.every(x=>typeof x==='string'))return null
  if(Object.hasOwn(a,'observed_child_count')&&(!Number.isSafeInteger(a.observed_child_count)||a.observed_child_count<0||a.observed_child_count>1000000))return {...a,observed_child_count:null,observed_child_active:null}
  return a
 }
 const childMetadataFor=name=>{
  if(!profile||q.isError||!Array.isArray(q.data?.profiles)||!sameScope())return null
  const a=q.data.profiles.find(p=>p.profile===name)?.activity,m=a?.child_metadata
  if(m===undefined)return undefined // old backend: retain the lease-only fallback
  if(a.version!==1||!Number.isFinite(a.observed_at)||!m||m.availability!=='available'||!Number.isSafeInteger(m.presentation_count)||m.presentation_count<0||m.presentation_count>50||!Array.isArray(m.children)||m.children.length>50||!m.children.every(x=>x&&typeof x.id==='string'&&x.id.length>0&&x.id.length<=256&&['queued','recent','stale','ended','completed','failed','interrupted'].includes(x.kind)&&typeof x.leased==='boolean')||new Set(m.children.filter(x=>x.kind==='queued'||x.kind==='recent').map(x=>x.id)).size!==m.presentation_count)return null
  return m
 }
 const covered=(x,owner)=>x.owner===owner?.name&&owner?.connectionId===connection&&sameSnapshotDataset(x.source,state.baseline?.source)&&x.connection===JSON.stringify(connection??null)&&x.database===state.baseline?.profiles.get(owner.name)?.database_id&&!x.read
 const visibleUnread=(x,owner,background)=>covered(x,owner)&&visible(x)&&!background.includes(x.session)
 // Snapshot v2 has no terminal timestamp. Keep first observation times only
 // in this scope, rather than dating restored unread entries to this mount.
 const unreadSince=(name,background)=>{
  if(!usable())return null
  const owner={name,connectionId:connection};let since=null
  for(const x of state.rows){const sample=state.observed.get(x.key);if(sample?.generation===activityScope.generation&&x.source===state.baseline.source&&!x.session_source_conflict&&visibleUnread(x,owner,background))since=Math.max(since||0,sample.since)}
  return since
 }
 const ackAll=async(owner,isCurrent=()=>true)=>{if(!usable()||!isCurrent())return;const selected=new Set(state.rows.filter(x=>covered(x,owner)).map(x=>x.key));if(!selected.size)return;state.queue=queueSnapshotStorage(async()=>{if(!usable()||!isCurrent())return;const rows=state.rows.map(x=>selected.has(x.key)&&covered(x,owner)?{...x,read:true}:x);await commitAck(owner,rows)}).catch(()=>{if(ref.current===state){state.failed=true;render(n=>n+1)}});await state.queue}
 if(q.data?.version===3)return {...(q.data.unreadLedger?shared:v3),version:3,retry:()=>void q.refetch({cancelRefetch:false})}
 // Source classification comes from the scoped completion ledger, not the
 // bounded recent list. Unknown/conflicting evidence stays visible.
 return {version:q.data?.version,activityFor,childMetadataFor,ackAll,unreadSince,clearedAt:name=>usable()&&state.baseline.profiles.has(name)?state.cleared.get(clearKey({name})):null,coverageReady:usable(),covers:name=>state.baseline?.profiles.has(name)===true,error:typeof rest!=='function'?tr('completion.unavailable'):state.failed?tr('completion.saveFailed'):q.isError?tr('completion.unavailable'):state.gap?tr('completion.rebuilt'):state.partial?tr('completion.partial'):null,retry:()=>retry(n=>n+1),has:(name,background=[])=>usable()&&state.rows.some(x=>visibleUnread(x,{name,connectionId:connection},background)),watermark:(owner,id,forAck=false)=>usable()?state.rows.filter(x=>matches(x,owner,id)&&(forAck||visible(x))).map(x=>x.key):[],ack:async(owner,id,keys,isCurrent=()=>true)=>{if(!usable()||!keys.length||!isCurrent())return;const selected=new Set(keys);state.queue=queueSnapshotStorage(async()=>{if(!usable()||!isCurrent())return;const rows=state.rows.map(x=>matches(x,owner,id)&&selected.has(x.key)&&covered(x,owner)?{...x,read:true}:x);await commitAck(owner,rows)}).catch(()=>{if(ref.current===state){state.failed=true;render(n=>n+1)}});await state.queue}}
}
const activityLabel=(n,t=tr)=>t('activity.observed',n)
// Activity inputs are tri-state: unknown does not invent a child or a count.
// Developer spacing leaves room for the outlined minutes and the next hand.
export const profileRailGap=developerMode=>developerMode?20:12
export function AvatarLayers({avatar,name,color,avatarRef,unread,waiting=false,offline=false,childRunning=null,childCount=null,childMetadata=null,runningCount=null,idleMinutes=null,attentionMinutes=null,developerMode=false,triggerProps={}}){
 const tr=useTranslator()
 const box=useRef(null),[width,setWidth]=useState(0)
 useEffect(()=>{const el=box.current;if(!el)return;const update=()=>setWidth(el.clientWidth);update();const ro=typeof ResizeObserver==='function'?new ResizeObserver(update):null;ro?.observe(el);return()=>ro?.disconnect()},[])
 const count=(Number.isSafeInteger(runningCount)&&runningCount>1?runningCount-1:0)+(Number.isSafeInteger(childCount)&&childCount>=0?childCount:childRunning===true?1:0)
 const available=Math.max(0,width-railMargin),natural=avatarSize+shadowStep*count,visible=Math.min(count,Math.max(0,Math.ceil((available-shadowStep)/shadowStep)))
 const extraRunning=Number.isSafeInteger(runningCount)&&runningCount>1?runningCount-1:0
 const seenChildren=new Set(),children=childMetadata?.children?.filter(x=>{if(!['queued','recent'].includes(x.kind)||seenChildren.has(x.id))return false;seenChildren.add(x.id);return true})||[]
 const shadowColor=i=>i<extraRunning?statusColor.working:children[i-extraRunning]?.leased?statusColor.working:children[i-extraRunning]?.kind==='queued'?statusColor.waiting:statusColor.unknown
 const face=(ref,index=0)=>{const shadow=index>0,props={ref,'data-avatar':shadow?undefined:true,'data-child-shadow':shadow||undefined,className:'profile-rail-avatar',style:{...s.avatar,width:avatarSize,height:avatarSize,boxSizing:'border-box',border:0,boxShadow:shadow||offline?'none':ringShadow(color),position:'absolute',left:0,top:0,zIndex:shadow?-index:1,filter:offline?'grayscale(1)':undefined,pointerEvents:avatar?'none':undefined},...(avatar?{src:avatar,alt:''}:{children:nameInitial(name)})};if(!avatar)Object.assign(props.style,letterTile(avatarSize,props.children));return jsx(avatar?'img':'span',props,index)}
 // Idle beyond a day is shown as ">24h", not an exact count.
 const minutes=attentionMinutes??idleMinutes,label=minutes===null?null:attentionMinutes===null&&minutes>=1440?'>24h':Math.floor(minutes/60)+'h'+minutes%60+'m'
 return jsx('span',{ref:box,style:{display:'block',width:'100%',height:avatarRow},children:jsxs('span',{'data-avatar-stack':true,style:{position:'relative',display:'block',margin:'0 auto',left:developerMode&&waiting&&width?Math.min(0,(width+Math.min(natural,available))/2-avatarSize-10):undefined,width:Math.min(natural,available),height:avatarRow},children:[jsx('span',{style:{position:'absolute',inset:0,overflow:'hidden',zIndex:0},children:Array.from({length:visible},(_,i)=>jsxs('span',{style:{position:'absolute',left:(i+1)*shadowStep,top:1.5,width:avatarSize,height:avatarSize,zIndex:-(i+1),opacity:Math.max(0,1-(i+1)/7),pointerEvents:'none'},children:[face(null,i+1),jsx('span',{'data-child-outline':true,'aria-hidden':true,style:{position:'absolute',left:0,top:0,width:avatarSize,height:avatarSize,borderRadius:'22%',boxShadow:'inset 0 0 0 1px '+shadowColor(i),zIndex:-(i+1),pointerEvents:'none'}})]},i))}),jsx(PopoverTrigger,{asChild:true,children:jsx('button',{...triggerProps,ref:avatarRef,type:'button',className:'profile-rail-hit',style:{...s.hit,position:'absolute',left:0,top:1.5,width:avatarSize,height:avatarSize,zIndex:1},children:face(null)})}),offline?jsx('span',{'data-avatar-outline':true,'aria-hidden':true,style:{position:'absolute',left:0,top:1.5,width:avatarSize,height:avatarSize,borderRadius:'22%',boxShadow:ringShadow(color),zIndex:2,pointerEvents:'none'}}):null,waiting||unread?jsx('span',{'data-completion-badge':unread&&!waiting||undefined,'data-avatar-waiting':waiting||undefined,'aria-hidden':true,style:{position:'absolute',left:avatarSize-8,top:-5,zIndex:3,pointerEvents:'none',...(waiting?{fontSize:14,lineHeight:1}:{...unreadCircle,left:avatarSize-6,top:-3})},children:waiting?'✋':undefined}):null,label!==null?jsx('span',{[attentionMinutes===null?'data-idle-minutes':'data-elapsed-minutes']:true,'aria-hidden':true,style:{position:'absolute',left:avatarSize/2,top:Math.ceil(avatarSize+avatarRing+2),transform:'translateX(-50%)',zIndex:4,color:'#fff',fontSize:label.length>=10?5.5:label.length>=9?6:label.length>=8?7:label.length>=6?8:10,fontWeight:700,lineHeight:1,whiteSpace:'nowrap',textShadow:'-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000',pointerEvents:'none'},children:label}):null,Number.isSafeInteger(runningCount)&&runningCount>=2?jsx('span',{'data-running-count':true,title:activityLabel(runningCount,tr),'aria-hidden':true,style:{position:'absolute',left:avatarSize-8,bottom:0,zIndex:3,borderRadius:'50%',minWidth:17,height:17,lineHeight:'17px',textAlign:'center',fontSize:9,color:'var(--ui-text-primary)',background:'var(--ui-bg-elevated)',border:'1px solid var(--ui-stroke-secondary)',pointerEvents:'none'},children:'x'+runningCount}):null]})})
}
// Fixed legacy set: future supported adapters must remain visible after migration.
const legacyMessagingSources=['telegram','discord','whatsapp','whatsapp_cloud','slack','signal','mattermost','matrix','email','sms','dingtalk','feishu','wecom','wecom_callback','weixin','bluebubbles','qqbot','yuanbao','line','google_chat','teams','irc','simplex']
const defaultPreferences={hideOffline:false,showCron:false,showBotChat:false,showAvatars:true,developerMode:false,hiddenMessagingSources:[],hiddenProfiles:[],recentSessionCount:defaultRecentSessionCount}
const profileVisible=(p,settings)=>!settings.hiddenProfiles.includes(p.name)&&(!settings.hideOffline||p.status!=='offline')
function createPreferences(storage){
 let value=defaultPreferences,ready=false,error='',pending=false,version=0
 let observedSources=[],snapshot={...value,observedSources,ready,error,pending};const listeners=new Set()
 const emit=()=>{snapshot={...value,observedSources,ready,error,pending};for(const fn of listeners)fn()}
 const valid=x=>x&&typeof x.hideOffline==='boolean'&&typeof x.showCron==='boolean'&&(x.showBotChat===undefined||typeof x.showBotChat==='boolean')&&(x.showAvatars===undefined||typeof x.showAvatars==='boolean')&&(x.developerMode===undefined||typeof x.developerMode==='boolean')&&(x.hideMessaging===undefined||typeof x.hideMessaging==='boolean')&&(x.hiddenMessagingSources===undefined||Array.isArray(x.hiddenMessagingSources)&&x.hiddenMessagingSources.every(v=>typeof v==='string'&&v.length>0&&v.length<=256))&&Array.isArray(x.hiddenProfiles)&&x.hiddenProfiles.every(v=>typeof v==='string'&&v.length>0)
 Promise.resolve().then(async()=>{if(!storage?.get||!storage?.set)throw Error();const saved=await storage.get('display-settings-v1');if(saved!==undefined&&saved!==null){if(!valid(saved))throw Error();value={hideOffline:saved.hideOffline,showCron:saved.showCron,showBotChat:saved.showBotChat??false,showAvatars:saved.showAvatars??true,developerMode:saved.developerMode??false,hiddenMessagingSources:[...new Set(saved.hiddenMessagingSources??(saved.hideMessaging?legacyMessagingSources:[]))],hiddenProfiles:[...new Set(saved.hiddenProfiles)],recentSessionCount:normalizeRecentSessionCount(saved.recentSessionCount)}}ready=true;emit()}).catch(()=>{error={translationKey:'settings.readFailed'};emit()})
 return {get:()=>snapshot,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},observe:sources=>{if(JSON.stringify(observedSources)!==JSON.stringify(sources)){observedSources=sources;emit()}},save:async next=>{if(!ready||pending||!valid(next)||!Array.isArray(next.hiddenMessagingSources)||!recentSessionCounts.includes(next.recentSessionCount))return;pending=true;error='';emit();const n=++version;try{await storage.set('display-settings-v1',next);const saved=await storage.get('display-settings-v1');if(JSON.stringify(saved)!==JSON.stringify(next))throw Error();if(n===version)value=next}catch{error={translationKey:'settings.saveFailed'}}finally{pending=false;emit()}}}
}
const labelIcon=(name,fallback)=>sdk.Codicon?jsx(sdk.Codicon,{name,size:'0.875rem','aria-hidden':true}):fallback
const composingKey=e=>e.nativeEvent.isComposing||e.keyCode===229
// Focus also leaves the document's active element alone when the whole window is deactivated.
const windowBlur=e=>document.activeElement===e.target
function LabelRow({label,panel,setPanel,used,disabled,buttonStyle,onSave,onRemove}){
 const tr=useTranslator(),panelId=React.useId(),[text,setText]=useState(null),colorButton=useRef(null),trash=useRef(null),input=useRef(null),composed=useRef('')
 const {draft,color}=label,stored=draft?label.name:labelName(tr,label),value=text??stored,title=stored||tr('settings.newLabel'),blank=!cleanLabelName(value)
 const colorName=key=>Object.hasOwn(labelColors,key)?tr('settings.colors.'+key):key
 const limited=(next,old)=>[...next].length<=labelNameLimit?next:[...old].length>=labelNameLimit?old:[...next].slice(0,labelNameLimit).join('')
 const commit=()=>{
  const name=cleanLabelName(value)
  if(name&&(draft||name!==stored))onSave(draft?{name,color}:{name})
  setText(null)
 }
 const close=()=>{(panel==='remove'?trash:colorButton).current?.focus();setPanel(null)}
 const pick=key=>{(draft?input:colorButton).current?.focus();setPanel(null);if(key!==color)onSave({color:key})}
 const consume=e=>{e.preventDefault();e.stopPropagation()}
 const onNameKey=e=>{
  if(composingKey(e))return
  if(e.key==='Enter'){e.preventDefault();if(draft&&blank)onRemove(true);else commit()}
  else if(e.key==='Escape'&&(draft||value!==stored)){consume(e);if(draft)onRemove(true);else setText(null)}
 }
 // A blank draft goes away on blur, so its own buttons must not take the focus before their click.
 const keepFocus=draft?e=>e.preventDefault():undefined
 const iconButton={...buttonStyle,flex:'none',display:'grid',placeItems:'center',width:30,height:30,padding:0}
 const box={display:'flex',flexWrap:'wrap',alignItems:'center',gap:6,padding:'6px 0 4px'}
 return jsxs('div',{'data-label-row':label.id,'data-label-draft':draft||undefined,style:{padding:'3px 0'},
  onKeyDown:e=>{if(panel&&e.key==='Escape'&&!composingKey(e)){consume(e);close()}},
  onBlur:e=>{if(draft&&blank&&!windowBlur(e)&&!e.currentTarget.contains(e.relatedTarget))onRemove(false)},children:[
  jsxs('div',{style:{display:'flex',alignItems:'center',gap:8},children:[
   jsx('button',{ref:colorButton,type:'button',disabled,'aria-label':tr('settings.labelColor',title,colorName(color)),title:colorName(color),'aria-expanded':panel==='color','aria-controls':panel==='color'?panelId:undefined,onMouseDown:keepFocus,onClick:()=>panel==='color'?close():setPanel('color'),style:iconButton,children:labelDot(labelColor(color),12)}),
   jsx(sdk.Input||'input',{ref:input,'aria-label':tr('settings.labelName',title),value,disabled,autoFocus:draft,placeholder:draft?tr('settings.newLabel'):undefined,
    onChange:e=>setText(e.nativeEvent.isComposing?e.target.value:limited(e.target.value,value)),onCompositionStart:()=>{composed.current=value},onCompositionEnd:e=>setText(limited(e.target.value,composed.current)),
    onKeyDown:onNameKey,onBlur:e=>{if(!windowBlur(e)&&!(draft&&blank))commit()},style:{flex:'1 1 auto',minWidth:0,maxWidth:260,height:30}}),
   jsx('button',{ref:trash,type:'button',disabled,'aria-label':tr('settings.removeLabelNamed',title),title:tr('settings.removeLabel'),'aria-expanded':used?panel==='remove':undefined,'aria-controls':panel==='remove'?panelId:undefined,onMouseDown:keepFocus,onClick:()=>panel==='remove'?close():used?setPanel('remove'):onRemove(true),style:{...iconButton,border:0,background:'transparent',color:'var(--ui-text-secondary)'},children:labelIcon('trash','×')})
  ]}),
  panel==='color'?jsx('div',{id:panelId,role:'group','aria-label':tr('settings.chooseLabelColor',title),style:box,children:Object.keys(labelColors).map((key,i)=>{
   const pressed=key===color
   return jsx('button',{type:'button','data-label-color':key,disabled,'aria-pressed':pressed,'aria-label':colorName(key),title:colorName(key),autoFocus:pressed||!i&&!Object.hasOwn(labelColors,color),onClick:()=>pick(key),style:{...iconButton,width:28,height:28,...(pressed?{border:'1px solid var(--ui-accent)',background:'var(--ui-control-active-background)'}:{border:'1px solid transparent',background:'transparent'})},children:labelDot(labelColor(key),14)},key)
  })}):panel==='remove'?jsxs('div',{id:panelId,role:'group','aria-label':tr('settings.removeLabelNamed',title),style:box,children:[
   jsx('span',{id:panelId+'-text',style:{fontSize:12,lineHeight:1.5,color:'var(--ui-text-primary)',marginRight:4,overflowWrap:'anywhere'},children:tr('settings.removeLabelConfirm',title,used)}),
   jsxs('div',{style:{display:'flex',gap:8},children:[
    jsx('button',{type:'button',disabled,'aria-describedby':panelId+'-text',onClick:()=>onRemove(true),style:{...buttonStyle,color:'var(--ui-red, #e53935)'},children:tr('settings.removeLabel')}),
    jsx('button',{type:'button',autoFocus:true,'aria-describedby':panelId+'-text',onClick:close,style:buttonStyle,children:tr('common.cancel')})
   ]})
  ]}):null
 ]})
}
function AutoLabel({labels,current,buttonStyle,onChoose,focusSwitch}){
 const tr=useTranslator(),box=useRef(null),focused=useRef(false)
 // A failed save or a label removed elsewhere can take away the button that has the focus.
 React.useLayoutEffect(()=>{
  if(!focused.current||box.current?.contains(document.activeElement))return
  if(box.current)box.current.querySelector('[aria-checked=true]').focus()
  else{focused.current=false;focusSwitch()}
 })
 if(!current)return null
 const onKeyDown=e=>{
  const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key]
  if(!step||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  e.preventDefault()
  const all=[...e.currentTarget.children],next=(all.indexOf(e.target)+step+all.length)%all.length
  all[next].focus();onChoose(labels[next].id)
 }
 return jsx('div',{ref:box,role:'radiogroup','aria-label':tr('settings.autoLabelChoice'),onKeyDown,onFocus:()=>{focused.current=true},onBlur:e=>{if(!windowBlur(e))focused.current=false},style:{display:'flex',flexWrap:'wrap',gap:8},children:labels.map(label=>{
  const checked=label.id===current.id
  return jsxs('button',{type:'button',role:'radio','data-auto-label':label.id,'aria-checked':checked,tabIndex:checked?0:-1,onClick:()=>onChoose(label.id),style:{...buttonStyle,display:'inline-flex',alignItems:'center',gap:6,maxWidth:'100%',textAlign:'left',...(checked?{border:'1px solid var(--ui-accent)',background:'var(--ui-control-active-background)'}:null)},children:[labelDot(labelColor(label.color),8),jsx('span',{style:{minWidth:0,overflowWrap:'anywhere'},children:labelName(tr,label)})]},label.id)
 })})
}
function LabelSettings({rest,scope,subscribe,description,buttonStyle,toggle}){
 const tr=useTranslator(),{ready,failed,outdated,autoOutdated,marks,labels,editLabel}=useMarks(rest,scope,subscribe),autoSwitch=useRef(null)
 const [drafts,setDrafts]=useState([]),[panel,setPanel]=useState(null),[error,setError]=useState(null),add=useRef(null),focusAdd=useRef(false)
 const editable=ready&&!outdated,unavailable=typeof rest!=='function'||failed
 const listed=editable?[...labels,...drafts.filter(d=>!labels.some(l=>l.id===d.id))]:outdated?labels:[]
 const full=listed.length>=labelLimit,addDisabled=!editable||full||typeof sdk.randomUuid!=='function'
 // Removing a row takes the focus with it, and only this render can enable the button again.
 React.useLayoutEffect(()=>{if(focusAdd.current){focusAdd.current=false;add.current?.focus()}})
 const drop=id=>setDrafts(list=>list.filter(d=>d.id!==id))
 async function save(id,patch){
  setError(null)
  try{await editLabel(id,patch);drop(id)}
  catch(e){setError({message:()=>tr('settings.labelFailure',errorMessage(e,tr)||tr('errors.unknown'))})}
 }
 // A draft keeps its id and text until it is stored, so trying again cannot create a second label.
 const change=(label,patch)=>{
  if(label.draft)setDrafts(list=>list.map(d=>d.id===label.id?{...d,...patch}:d))
  if(!label.draft||patch.name)void save(label.id,patch)
 }
 const remove=(label,refocus)=>{
  focusAdd.current=refocus;setPanel(null);drop(label.id)
  if(!label.draft)void save(label.id,null)
 }
 const create=()=>{
  const color=Object.keys(labelColors).find(key=>!listed.some(l=>l.color===key))??'gray'
  setPanel(null);setDrafts(list=>[...list,{id:sdk.randomUuid().toLowerCase(),name:'',color,draft:true}])
 }
 const auto=editable?labels.find(l=>l.auto):undefined
 const setAuto=on=>{const label=on?labels.find(l=>l.id==='in_progress')??labels[0]:auto;if(label)void save(label.id,{auto:on})}
 const note=editable?null:outdated?'settings.labelsOutdated':unavailable?'settings.labelsUnreachable':'settings.labelsLoading'
 const noteLine=key=>jsx('p',{'data-label-note':true,style:{...description,color:'var(--ui-text-primary)'},children:tr(key)})
 return jsxs('section',{'data-label-settings':true,'aria-label':tr('settings.labels'),style:{padding:'12px 0'},children:[
  jsx('div',{style:{fontSize:13,fontWeight:600,color:'var(--ui-text-primary)'},children:tr('settings.labels')}),
  jsx('p',{style:description,children:tr('settings.labelsHelp')}),
  note?noteLine(note):null,
  jsx('div',{style:{marginTop:8},children:listed.map(label=>jsx(LabelRow,{label,disabled:!editable,used:marks.filter(m=>m.label===label.id).length,panel:panel?.id===label.id?panel.kind:null,setPanel:kind=>setPanel(kind&&{id:label.id,kind}),buttonStyle:{...buttonStyle,cursor:editable?'pointer':'default',opacity:editable?1:.55},onSave:patch=>change(label,patch),onRemove:refocus=>remove(label,refocus)},label.id))}),
  jsxs('div',{style:{display:'flex',flexWrap:'wrap',alignItems:'center',gap:10,marginTop:5},children:[
   // Keeps a draft's field focused through the press, so its row cannot move the button away from the click.
   jsxs('button',{ref:add,type:'button','data-label-add':true,disabled:addDisabled,onMouseDown:e=>e.preventDefault(),onClick:create,style:{...buttonStyle,display:'inline-flex',alignItems:'center',gap:6,cursor:addDisabled?'default':'pointer',opacity:addDisabled?.55:1},children:[labelIcon('add','+'),tr('settings.addLabel')]}),
   editable&&full?jsx('span',{style:{fontSize:12,color:'var(--ui-text-secondary)'},children:tr('settings.labelLimit',labelLimit)}):null
  ]}),
  toggle(tr('settings.autoLabel'),tr('settings.autoLabelHelp'),!!auto,setAuto,!editable||autoOutdated||!labels.length,autoSwitch),
  editable&&autoOutdated?noteLine('settings.labelsOutdated'):null,
  jsx(AutoLabel,{labels,current:auto,buttonStyle,onChoose:id=>{if(id!==auto?.id)void save(id,{auto:true})},focusSwitch:()=>autoSwitch.current?.focus()}),
  error?jsx('p',{role:'alert',style:{...description,color:'var(--ui-red, #e53935)'},children:localizeError(error)}):null
 ]})
}
function Settings({preferences,rest,subscribe}){
 const tr=useTranslator()
 const settings=useSyncExternalStore(preferences.subscribe,preferences.get,preferences.get)
 const scope=useActivityScope(),{connection:connectionId,profile,epoch,generation}=scope
 const q=useQuery({queryKey:['sessioncrew','settings-roster',connectionId,profile,epoch,generation],enabled:!!profile,retry:false,queryFn:async()=>{const r=await bounded(()=>host.profiles.list({connectionId,profile}),'settings.profileList');if(!Array.isArray(r?.profiles)||!matchesGatewayScope(connectionId,profile,epoch,generation))throw new LocalizedError('settings.profileUnavailable');return r.profiles.filter(p=>typeof p.name==='string'&&p.name)}})
 const save=patch=>preferences.save({hideOffline:settings.hideOffline,showCron:settings.showCron,showBotChat:settings.showBotChat,showAvatars:settings.showAvatars,developerMode:settings.developerMode,hiddenMessagingSources:settings.hiddenMessagingSources,hiddenProfiles:settings.hiddenProfiles,recentSessionCount:normalizeRecentSessionCount(settings.recentSessionCount),...patch})
 const disabled=!settings.ready||settings.pending
 const description={fontSize:12,lineHeight:1.5,color:'var(--ui-text-secondary)',margin:'3px 0 0'}
 const toggle=(label,detail,checked,onChange,off=disabled,ref)=>jsxs('div',{style:{display:'flex',gap:16,alignItems:'center',justifyContent:'space-between',padding:'12px 0'},children:[jsxs('div',{style:{minWidth:0},children:[jsx('div',{style:{fontSize:13,fontWeight:600,color:'var(--ui-text-primary)'},children:label}),jsx('p',{style:description,children:detail})]}),jsx('button',{ref,type:'button',role:checked==='mixed'?'checkbox':'switch','aria-label':label,'aria-checked':checked,disabled:off,onClick:()=>onChange(checked==='mixed'||!checked),style:{position:'relative',flex:'0 0 auto',width:32,height:18,padding:0,border:0,borderRadius:9,cursor:off?'default':'pointer',background:checked?'var(--ui-accent)':'var(--ui-stroke-secondary)',opacity:off?0.55:1},children:jsx('span',{'aria-hidden':true,style:{position:'absolute',top:2,left:checked==='mixed'?9:checked?16:2,width:14,height:14,borderRadius:'50%',background:'var(--ui-bg-elevated)'}})})]})
 const observed=messagingPlatforms.filter(([,sources])=>sources.some(s=>settings.observedSources.includes(s)))
 const other=messagingPlatforms.filter(p=>!observed.includes(p))
 const platform=([name,sources])=>{const count=sources.filter(s=>!settings.hiddenMessagingSources.includes(s)).length,visible=count===sources.length?true:count===0?false:'mixed';return jsx('div',{children:toggle(name,visible==='mixed'?tr('settings.partiallyShown'):null,visible,v=>save({hiddenMessagingSources:v?settings.hiddenMessagingSources.filter(s=>!sources.includes(s)):[...new Set([...settings.hiddenMessagingSources,...sources])]}))},name)}
 const bulkStyle={minHeight:30,padding:'5px 10px',border:'1px solid var(--ui-stroke-secondary)',borderRadius:5,background:'var(--ui-bg-elevated)',color:'var(--ui-text-primary)',cursor:disabled?'default':'pointer'}
 const recentCountLabel=tr('settings.recentSessionCount'),recentCount=normalizeRecentSessionCount(settings.recentSessionCount)
 const recentCountControl=jsxs('div',{style:{display:'flex',flexWrap:'wrap',gap:10,alignItems:'center',justifyContent:'space-between',padding:'12px 0'},children:[
  jsx('div',{style:{fontSize:13,fontWeight:600,color:'var(--ui-text-primary)'},children:recentCountLabel}),
  jsx('div',{role:'group','aria-label':recentCountLabel,style:{display:'flex',flexWrap:'wrap',gap:8},children:recentSessionCounts.map(count=>{
   const pressed=count===recentCount
   return jsx('button',{type:'button',disabled,'aria-pressed':pressed,'aria-disabled':pressed||undefined,onClick:()=>{if(!pressed)save({recentSessionCount:count})},style:{...bulkStyle,...(pressed?{border:'1px solid var(--ui-accent)',background:'var(--ui-control-active-background)',fontWeight:600}:null)},children:count},count)
  })})
 ]})
 return jsxs('div',{style:{padding:20,width:'100%',boxSizing:'border-box'},children:[jsx('h2',{children:'SessionCrew'}),toggle(tr('settings.hideOffline'),tr('settings.offlineHelp'),settings.hideOffline,v=>save({hideOffline:v})),toggle(tr('settings.showCron'),tr('settings.cronHelp'),settings.showCron,v=>save({showCron:v})),toggle(tr('settings.showBotChat'),tr('settings.botChatHelp'),settings.showBotChat,v=>save({showBotChat:v})),toggle(tr('settings.showAvatars'),tr('settings.avatarsHelp'),settings.showAvatars,v=>save({showAvatars:v})),toggle(tr('settings.developerMode'),tr('settings.developerHelp'),settings.developerMode,v=>save({developerMode:v})),recentCountControl,jsx(LabelSettings,{rest,scope,subscribe,description,toggle,buttonStyle:{...bulkStyle,cursor:'pointer'}},JSON.stringify([connectionId,profile,epoch,generation])),jsxs('div',{style:{padding:'12px 0'},children:[jsxs('div',{style:{display:'flex',flexWrap:'wrap',alignItems:'center',gap:10},children:[jsxs('div',{style:{flex:'1 1 340px',minWidth:0},children:[jsx('div',{style:{fontSize:13,fontWeight:600,color:'var(--ui-text-primary)'},children:tr('settings.platforms')}),jsx('p',{style:description,children:tr('settings.messagingHelp')})]}),jsxs('div',{style:{display:'flex',flexWrap:'wrap',gap:8,marginLeft:'auto'},children:[jsx('button',{type:'button',disabled,style:bulkStyle,onClick:()=>save({hiddenMessagingSources:settings.hiddenMessagingSources.filter(s=>!messagingSources.has(s))}),children:tr('settings.showAllPlatforms')}),jsx('button',{type:'button',disabled,style:bulkStyle,onClick:()=>save({hiddenMessagingSources:[...new Set([...settings.hiddenMessagingSources,...messagingSources])]}),children:tr('settings.hideAllPlatforms')})]})]}),observed.map(platform),jsxs('details',{children:[jsx('summary',{style:{cursor:'pointer',padding:'10px 0',color:'var(--ui-text-primary)',fontSize:13},children:tr('settings.otherPlatforms')}),...other.map(platform)]})]}),jsxs('section',{style:{padding:'12px 0'},children:[jsx('div',{style:{fontSize:13,fontWeight:600,color:'var(--ui-text-primary)'},children:tr('settings.visibleProfiles')}),jsx('p',{style:description,children:tr('settings.storageHelp')}),q.isPending?jsx('p',{children:tr('settings.loadingProfiles')}):q.isError?jsx('p',{role:'alert',children:tr('settings.profileLoadFailed')}):jsx('div',{style:{display:'flex',flexWrap:'wrap',gap:8,marginTop:10},children:(q.data||[]).map(p=>{const visible=!settings.hiddenProfiles.includes(p.name);return jsx('button',{type:'button','aria-pressed':visible,disabled,onClick:()=>save({hiddenProfiles:visible?[...settings.hiddenProfiles,p.name]:settings.hiddenProfiles.filter(x=>x!==p.name)}),style:{minHeight:30,maxWidth:'100%',overflowWrap:'anywhere',padding:'5px 10px',border:'1px solid '+(visible?'var(--ui-accent)':'var(--ui-stroke-secondary)'),borderRadius:5,background:visible?'var(--ui-accent)':'var(--ui-bg-elevated)',color:visible?'var(--dt-midground-foreground, var(--ui-bg-editor))':'var(--ui-text-primary)',fontSize:12,cursor:disabled?'default':'pointer',opacity:disabled?0.55:1},children:p.name},p.name)})})]}),settings.error?jsx('p',{role:'alert',children:settings.error.translationKey?tr(settings.error.translationKey):localizeError(settings.error)}):null]})
}
function useRecentPrewarm({connection,profile,activation,generation,owners,ready,selectedRef,botChat=false}){
 const latest=useRef(null),wake=useRef(null)
 React.useLayoutEffect(()=>{
  const client=sdk.queryClient,cache=client?.getQueryCache?.()
  if(!profile||!client?.prefetchQuery||!client.getQueryState||!client.isFetching||!cache?.subscribe||typeof document==='undefined')return
  const scope=[connection,profile,activation,generation],prefix=['sessioncrew','recent',...scope]
  const attempted=new Set()
  let queue=null,timer=null,stopped=false
  const atoms=[host.state.connectionId,host.state.gatewayProfile]
  const sameScope=()=>!stopped&&matchesGatewayScope(connection,profile,activation,generation)
  const canRun=()=>sameScope()&&latest.current?.ready&&document.visibilityState==='visible'&&navigator.onLine!==false&&!selectedRef.current&&client.isFetching({queryKey:prefix.slice(0,2)})<recentWarmLimit
  const clear=()=>{clearTimeout(timer);timer=null}
  function next(){
   timer=null
   if(!canRun())return
   while(queue.length){
    const name=queue.shift(),owner=latest.current.owners.get(name)
    if(!owner||attempted.has(name))continue
    const query=recentQuery(scope,owner,botChat),state=client.getQueryState(query.queryKey)
    if(state&&(state.fetchStatus!=='idle'||state.dataUpdateCount||state.errorUpdateCount))continue
    if(recentWarm(owner,botChat))continue
    attempted.add(name)
    // Do not leave an offline prefetch paused inside QueryClient to auto-start later.
    void client.prefetchQuery({...query,queryFn:()=>recentData(owner,'background',botChat),networkMode:'always'})
    pump()
    return
   }
  }
  const pump=()=>{
   // Snapshot order once. The live owner map is only for dispatch-time validation.
   if(queue===null&&sameScope()&&latest.current?.ready)queue=[...latest.current.owners.keys()]
   if(!queue?.length||!canRun()){clear();return}
   // Yield to browser and query callbacks; recheck guards on the next turn.
   if(timer===null)timer=setTimeout(next,0)
  }
  wake.current=pump
  const unsubscribe=cache.subscribe(event=>{
   const key=event.query?.queryKey
   // Requests of an earlier activation hold the same budget, so their end also frees a slot here.
   if(event.type!=='updated'||key?.[0]!==prefix[0]||key[1]!==prefix[1])return
   if(event.action?.type==='fetch'&&prefix.every((part,i)=>key[i]===part))attempted.add(key[prefix.length+1])
   pump()
  })
  const unwatch=atoms.map(atom=>atom.subscribe?.(()=>{if(!sameScope()){stopped=true;clear()}}))
  document.addEventListener('visibilitychange',pump)
  window.addEventListener('online',pump);window.addEventListener('offline',pump)
  return()=>{
   stopped=true;clear();wake.current=null;unsubscribe();unwatch.forEach(off=>off?.())
   document.removeEventListener('visibilitychange',pump)
   window.removeEventListener('online',pump);window.removeEventListener('offline',pump)
  }
 },[connection,profile,activation,generation,selectedRef,botChat])
 React.useLayoutEffect(()=>{latest.current={owners,ready};wake.current?.()})
}
function Rail({storage,rest,preferences,lastQuotes,subscribe}){
 const tr=useTranslator()
 const connectionId=useValue(host.state.connectionId),profile=useValue(host.state.gatewayProfile)
 const settings=useSyncExternalStore(preferences.subscribe,preferences.get,preferences.get)
 const activityScopeNow=useActivityScope(),push=useStatusPush(subscribe,activityScopeNow)
 const completion=useCompletion(storage,rest,activityScopeNow,settings.showCron,settings.hiddenMessagingSources,preferences,settings.showBotChat,push)
 const marks=useSessionMarks(rest,activityScopeNow,settings,subscribe)
 const [office,clock,idleStarts,idleFences,estimateFences,oneshotFences]=useRailSnapshot(rest,connectionId,profile,activityScopeNow,push)
 const [activityMap,setActivityMap]=useState({}),railItems=useRef(new Map())
 const onActivity=useCallback((name,key,activity,since,conflict=false)=>{
  if(activity&&!activity.live&&Array.isArray(activity.background)&&(activity.working||activity.background.length||activity.waiting)){
   fenceAt(idleFences,name,activity.observedAt)
   if(idleStarts.get(name)?.sampledAt<=activity.observedAt)idleStarts.delete(name)
   fenceAt(estimateFences,name,activity.observedAt)
  }
  setActivityMap(previous=>{
  const old=previous[key]
  if(!activity&&!conflict&&!old||old?.activity===activity&&old?.since===since&&old?.conflict===conflict)return previous
  const next={...previous}
  if(activity===undefined)delete next[key]
  else next[key]={activity,since,conflict}
  return next
  })
 },[idleStarts,idleFences,estimateFences])
 const activation=activityScopeNow.epoch
 const [selected,setSelected]=useState(null),[projectOwner,setProjectOwner]=useState(null),[routeGeneration,setRouteGeneration]=useState(0),selectedRef=useRef(null),selectionEpoch=useRef(0),quickOpens=useRef(new Set()),pending=useRef(new Map()),createdProjects=useRef(new Map()),unknownProjects=useRef(new Set()),dialogActive=useRef(false)
 const statusDialog=useRef(null),rowLayer=useRef(null),rowChanges=useRef(new Map()),[,refreshRowChanges]=useState(0)
 const launchEpoch=useRef(null),[,refreshLaunch]=useState(0)
 const select=useCallback((key,mode='panel',scope=null)=>{
  if(key===(selectedRef.current?.key??null)&&(!key||mode===selectedRef.current.mode))return
  selectionEpoch.current++;rowLayer.current=null;setProjectOwner(null)
  const value=key===null?null:{key,mode,scope};selectedRef.current=value;setSelected(value)
 },[])
 const isSelectionScopeCurrent=()=>!selected?.scope||selected.scope.generation===activityScope.generation&&selected.scope.activation===(sdk.gatewayActivationEpoch?.()??activation)
 useEffect(()=>{if(selectedRef.current===selected&&!isSelectionScopeCurrent())select(null)},[selected,activityScopeNow.generation,activation,select])
 useEffect(()=>{select(null)},[connectionId,profile,select])
 useEffect(()=>{
  // Observe transitions even if React batches a switch away and back.
  const atoms=[host.state.connectionId,host.state.gatewayProfile]
  let scope=atoms.map(atom=>atom.get())
  const check=()=>{const next=atoms.map(atom=>atom.get());if(next.some((value,i)=>value!==scope[i])){scope=next;select(null)}}
  const dispose=atoms.map(atom=>atom.subscribe?.(check))
  return()=>{dispose.forEach(fn=>fn?.());selectionEpoch.current++}
 },[select])
 const routes=useQuery({queryKey:['sessioncrew','routes',connectionId,profile,routeGeneration,activation,activityScopeNow.generation],queryFn:async()=>{const data=await bounded(()=>host.profileRoutes(),'common.routeLookup');if(!matchesGatewayScope(connectionId,profile,activation,activityScopeNow.generation))throw new LocalizedError('errors.connectionChanged');return data},enabled:!!profile,retry:false})
 const liveRoutes=useRef(null)
 React.useLayoutEffect(()=>{liveRoutes.current=routes.isSuccess?{connectionId,profile,data:routes.data}:null},[connectionId,profile,routes.isSuccess,routes.data])
 const q=useQuery({queryKey:['sessioncrew','roster',connectionId,profile,activation,activityScopeNow.generation],queryFn:async()=>{
  const result=await bounded(()=>host.profiles.list({connectionId,profile}),'settings.profileList')
  if(!Array.isArray(result?.profiles)) throw new Error('Invalid profile response')
  const rows=await Promise.all(result.profiles.map(async p=>{
   let avatar=null
   try {const asset=await bounded(()=>host.request('profiles.get_asset',{name:p.name,asset:'avatar'}),'common.avatar');if(asset?.found&&typeof asset.data==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(asset.data)) avatar=asset.data} catch {}
   return {...p,avatar}
  }))
  if(!matchesGatewayScope(connectionId,profile,activation,activityScopeNow.generation))throw new LocalizedError('errors.connectionChanged')
  return rows
 },enabled:!!profile,retry:false})
 const protocol=office.protocol??(completion.version===2?1:3),v3=protocol===3,collapse=office.confirmedV3||completion.version===3
 const projectionHistory=useRef(new Map()),nextProjections=new Map()
 React.useLayoutEffect(()=>{projectionHistory.current=nextProjections})
 const profileRows=(q.data??[]).filter(p=>typeof p.name==='string'),representatives=new Map()
 const targetFor=name=>{try{return routeFor(name,connectionId,routes.data).targetProfile}catch{return name}}
 if(collapse)for(const p of profileRows){const target=targetFor(p.name);if(!representatives.has(target)||p.name===target)representatives.set(target,p.name)}
 const profiles=profileRows.filter(p=>!collapse||representatives.get(targetFor(p.name))===p.name).map((p,index)=>{
  const attentionKey=JSON.stringify([connectionId,profile,activityScopeNow.generation,activityScopeNow.epoch,p.name,routes.data,protocol])
  if(v3){
   const target=targetFor(p.name),row=office.rows.get(target),now=Date.now(),skipOwnerReads=rowDecides(row,now)||office.awaitsRow(target),sample=activityMap[attentionKey]?.activity
   const projection=projectEvidence(sample,row?.evidence_version===3?row:null,projectionHistory.current.get(attentionKey),now,completion.has(target)||marks.hasUnread(target),push?PUSH_EVIDENCE_TTL:STATUS_TTL)
   nextProjections.set(attentionKey,projection)
   const statusReason=projection.status==='unknown'?office.reason??office.invalidOwners.get(target)??(row?'backendUnknown':'missing'):projection.status==='online_unobserved'?'onlineUnobserved':null
   return {...p,index,target,attentionKey,...projection,projection,skipOwnerReads,statusReason,idleKind:projection.idleSince?'observedSessionIdle':null,unreadSince:completion.unreadSince(target,[]),markedUnread:projection.unread&&!completion.has(target)}
  }
  const row=office.rows.get(p.name),base=railStatus(row)
  const evidence=activityMap[attentionKey],activity=evidence?.activity,waiting=activity?.waiting===true,background=activity?.background||[],working=activity?.working===true
  const idleAllowed=base==='idle'||base==='online_unobserved'&&(row.status_observation==='fresh_shared_gateway_no_observed_owner_work'||recentWork(row))
  const proof=row?.oneshotProof,now=Date.now()
  // An arbitrary idle RPC row is not owner idle. Only the existing confirmed
  // owner observation can veto overlapping/newer evidence; keep waiting and
  // explicit /status idle ahead of this fallback, not ahead of normal RPC work.
  const observedIdleAt=(evidence?.since||0)*1000
  const idleConflict=idleAllowed&&observedIdleAt>=proof?.sampledAt
  const leaseWorking=row?.online===true&&base!=='working'&&base!=='waiting'&&base!=='idle'&&row.waiting!==true&&!waiting&&!idleConflict&&proof?.sampledAt<=now&&now<proof.validUntil&&(!activityScopeNow.gateway||activityScopeNow.gateway==='open')
  let status=base;if(base!=='offline'&&(working||background.length&&base!=='waiting'||leaseWorking))status='working'
  const statusReason=status==='unknown'?office.reason??office.invalidOwners.get(p.name)??(row?'backendUnknown':'missing'):status==='online_unobserved'?'onlineUnobserved':null
  const canShowIdle=idleAllowed&&!waiting&&!ownBusyStatus(row,base)&&['idle','online_unobserved'].includes(status)
  // Last activity is an elapsed-time origin, not the time idle was observed.
  // Only a new observation can supersede a prior execution sample.
  const invalidAt=idleFences.get(p.name)
  const backendSince=canShowIdle&&(!invalidAt||row?.idleSampledAt>invalidAt)?row?.presentationIdleSince:null
  const observedSince=canShowIdle&&observedIdleAt>=(oneshotFences.get(p.name)||0)?evidence?.since:null,confirmedSince=Math.max(backendSince||0,observedSince||0)||null
  // Estimates only fill a gap; they cannot replace stronger evidence or
  // reuse an activity origin at or before observed work/waiting in this scope.
  const estimated=canShowIdle&&base==='online_unobserved'&&!confirmedSince&&!evidence?.conflict&&!activity?.unmatchedBackground&&(!activityScopeNow.gateway||activityScopeNow.gateway==='open')?lastActivityEstimate(row,Date.now()):null
  const estimateSince=estimated*1000>(estimateFences.get(p.name)||0)?estimated:null
  const idleSince=confirmedSince??estimateSince
  const idleKind=observedSince&&confirmedSince===observedSince?'observedIdle':backendSince&&row?.historicalIdle?'historicalIdle':estimateSince?'lastActivityElapsed':null
  const completionSince=settings.developerMode&&canShowIdle&&!idleSince&&!evidence?.conflict&&!activity?.unmatchedBackground&&(!activityScopeNow.gateway||activityScopeNow.gateway==='open')?completion.unreadSince(p.name,background):null
  const unreadSince=validIdleStart(completionSince,now)&&completionSince*1000>(estimateFences.get(p.name)||0)?completionSince:null
  const completed=completion.has(p.name,background),unread=completed||marks.hasUnread(targetFor(p.name))
  return {...p,index,attentionKey,status,statusReason,waiting,unread,markedUnread:unread&&!completed,idleAllowed,idleSince,idleKind,unreadSince}
 }).filter(p=>profileVisible(p,settings)).sort((a,b)=>{
  const order=p=>{
   if(p.status==='online_unobserved'&&(p.waiting||p.unread||p.idleSince)||p.status==='unknown'&&p.waiting)return statusOrder.idle
   return statusOrder[p.status]
  }
  const aRank=order(a),rank=aRank-order(b);if(rank)return rank
  const attention=p=>p.waiting?0:p.unread?1:2,attentionRank=attention(a)-attention(b);if(attentionRank)return attentionRank
  // Reading a profile's unread completion counts as recent attention: it moves up like newly idle.
  if(aRank===statusOrder.idle){const when=p=>Math.max(p.idleSince||0,completion.clearedAt(p.name)||0),x=when(a),y=when(b);if(x!==y)return y-x}
  return a.index-b.index
 })
 const routeStatus=routes.isPending?(routes.fetchStatus==='fetching'?'loading':tr('common.connectionNotReady')):routes.isError?tr('errors.routeLoadFailure',localizeError(errorMessage(routes.error,tr)||tr('errors.unknown'))):''
 const destinations=new Map(profiles.map(p=>{
  if(routeStatus)return [p.name,{owner:null,phase:routeStatus}]
  try{return [p.name,{owner:{connectionId,name:p.name,route:routeFor(p.name,connectionId,routes.data)},phase:''}]}
  catch(e){return [p.name,{owner:null,phase:errorMessage(e,tr)}]}
 }))
 const warmOwners=new Map([...destinations].filter(([,d])=>d.owner).map(([name,d])=>[name,d.owner]))
 useRecentPrewarm({connection:connectionId,profile,activation,generation:activityScopeNow.generation,owners:warmOwners,ready:settings.ready&&q.isSuccess&&q.fetchStatus==='idle'&&routes.isSuccess&&routes.fetchStatus==='idle',selectedRef,botChat:settings.showBotChat===true})
 if(q.isPending) return jsx('p',{children:q.fetchStatus==='idle'?tr('common.connectionNotReady'):tr('settings.loadingProfiles')})
 if(q.isError) return jsxs('div',{children:[jsx('p',{children:tr('settings.profilesUnknown')}),jsx('button',{onClick:()=>q.refetch(),children:tr('common.retry')})]})
 if(!q.data?.length) return jsx('p',{children:tr('settings.noProfiles')})
 const completionError=completion.error||(completion.coverageReady&&profiles.some(p=>!completion.covers(p.name))?tr('completion.profilePartial'):null)
 const lastStatus=office.reason&&office.lastSuccessAt?tr('status.railReason.lastSuccess',new Date(office.lastSuccessAt).toLocaleString()):''
 return jsx(StatusPushContext.Provider,{value:push,children:jsxs('div',{style:{height:'100%',minHeight:0,display:'flex',flexDirection:'column'},children:[jsxs(RailScroll,{style:{...s.rail,gap:profileRailGap(settings.developerMode),height:'auto',flex:'1 1 auto',minHeight:0,width:'100%',position:'relative',alignItems:'flex-start',paddingBottom:6,overflowX:'hidden',scrollbarWidth:'none'},children:[jsx('style',{children:'[data-profile-rail]::-webkit-scrollbar{display:none}'+railFadeCss+avatarContextCss}),jsx('style',{'data-letter-font':true,children:letterFontCss(settings.showAvatars?[]:profiles.map(p=>nameInitial(displayName(p))))}),...profiles.map(p=>{
  const name=displayName(p),avatar=settings.showAvatars?p.avatar:null,activity=v3?null:completion.activityFor(p.name),metadata=v3?{children:p.children,presentation_count:p.childCount}:completion.childMetadataFor(p.name),metadataLabel=(v3?p.childCount:metadata?.presentation_count)?tr('activity.childDisclaimer'):'',epoch=selectionEpoch.current,selectionKey=JSON.stringify([connectionId,profile,p.name]),active=selected?.key===selectionKey,compact=active&&selected.mode!=='panel',quick=compact&&selected.mode==='quick'
  const statusDetail=p.statusReason&&(p.statusReason==='onlineUnobserved'?tr('status.onlineUnobserved'):tr('status.railReason.'+p.statusReason))
  const statusDetails=[statusDetail,p.statusReason===office.reason?lastStatus:''].filter(Boolean)
  const activityDetail=activity?activityLabel(activity.observed_active_count,tr):''
  const isCurrent=()=>selectedRef.current?.key===selectionKey&&selectionEpoch.current===epoch&&matchesGatewayScope(connectionId,profile,activation,activityScopeNow.generation)
  const recentIsCurrent=()=>isCurrent()&&isSelectionScopeCurrent()
  const getLiveOwner=destination=>{
   const live=liveRoutes.current
   if(!isCurrent()||!live||live.connectionId!==connectionId||live.profile!==profile)return null
   try{const owner={connectionId,name:p.name,route:routeFor(p.name,connectionId,live.data)};return launchDestination(owner)===destination?owner:null}catch{return null}
  }
  const isLaunching=()=>isCurrent()&&launchEpoch.current===epoch
  const beginLaunch=()=>{
   launchEpoch.current=epoch
   refreshLaunch(n=>n+1)
   return()=>{if(launchEpoch.current===epoch)launchEpoch.current=null;refreshLaunch(n=>n+1)}
  }
  const {owner,phase}=destinations.get(p.name)
  const openMenu=e=>{e.preventDefault();if(!dialogActive.current&&!statusDialog.current)select(selectionKey,'menu')}
  const avatarActions={onContextMenu:openMenu,onKeyDown:e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')openMenu(e)},onClick:e=>{
   if(e.button===0&&e.detail>1){
    // Radix calls the child handler before its own click toggle.
    e.preventDefault()
    if(e.detail===2&&!dialogActive.current&&!statusDialog.current)select(selectionKey,'quick',{generation:activityScope.generation,activation:sdk.gatewayActivationEpoch?.()??activation})
   }else if(compact){e.preventDefault();select(selectionKey)}
  }}
  const preserveFocus=e=>{const next=selectedRef.current;if(next&&(next.key!==selectionKey||selectionEpoch.current!==epoch))e.preventDefault()}
  return jsx(RailItem,{itemRef:node=>{if(node)railItems.current.set(p.name,node);else railItems.current.delete(p.name)},children:jsx(GuardedPopover,{active,compact,isLaunching,onOpenChange:open=>{if(statusDialog.current||!open&&(dialogActive.current||rowLayer.current?.target.owner.name===p.name))return;if(open)select(selectionKey);else if(isCurrent())select(null)},children:(avatarRef,contentRef,onCloseAutoFocus,parentContentRef)=>[
   jsx(ProfileAvatar,{owner,ownerName:p.name,rest,attentionKey:p.attentionKey,idleAllowed:p.idleAllowed,onActivity,avatar,name,color:statusColor[p.status],avatarRef,developerMode:settings.developerMode,offline:p.status==='offline',clock,status:p.status,elapsedHint:p.idleKind,unreadSince:p.unreadSince,idleMinutes:settings.developerMode&&p.idleSince?elapsedMinutes(clock,p.idleSince):null,unread:p.unread,markedUnread:p.markedUnread,runningCount:v3?p.runningCount:activity?.observed_active_count,childMetadata:metadata,childCount:v3?p.childCount:metadata===undefined?activity?.observed_child_count:metadata?.presentation_count,childRunning:metadata!==undefined||activity&&Object.hasOwn(activity,'observed_child_count')?null:activity?.observed_child_active,projection:p.projection,protocol,skipOwnerReads:p.skipOwnerReads,triggerProps:{...avatarActions,'data-selected':active,'data-low':['idle','online_unobserved','offline','unknown'].includes(p.status),'data-state-name':p.status,'aria-label':tr('status.profileAria',name,tr({working:'status.working',waiting:'status.waiting',idle:'status.idle',online_unobserved:'status.onlineUnobserved',offline:'status.offline',unknown:'status.unknown'}[p.status]),p.unread&&!p.markedUnread,[p.markedUnread?tr('session.unread'):'',activityDetail].filter(Boolean).join(' · '),metadataLabel),'aria-description':statusDetails.join(' · ')||undefined,title:[activityDetail,metadataLabel,...statusDetails].filter(Boolean).join(' · ')||undefined}}),
   compact?jsx(PopoverContent,{ref:contentRef,variant:'menu','aria-label':name,'data-avatar-context':true,onCloseAutoFocus:preserveFocus,side:'right',align:'center',style:{width:'max-content',minWidth:'9rem',maxWidth:'calc(100vw - 24px)'},children:jsx(Recent,{owner,phase,completion,marks,settings,menu:{owner:{name:p.name,connectionId},quickOpens:quick?quickOpens.current:null,isCurrent:()=>!!parentContentRef.current&&recentIsCurrent(),getLiveOwner,getSettings:preferences.get},onOpened:()=>{if(recentIsCurrent())select(null)}},selected.mode)},'menu'):
   jsxs(PopoverContent,{ref:contentRef,onFocusOutside:e=>{if(isLaunching())e.preventDefault()},onInteractOutside:e=>{if(dialogActive.current||statusDialog.current||rowLayer.current)e.preventDefault()},onCloseAutoFocus:e=>{onCloseAutoFocus(e);preserveFocus(e)},side:'right',align:'center',collisionPadding:0,style:{...s.bubble,boxSizing:'border-box',position:'relative',padding:'min(16px, 5vh) 16px',maxHeight:projectOwner===selectionKey?primaryWithProjectsHeight:primaryViewportHeight},children:[
    jsxs('div',{style:{display:'flex',gap:11,alignItems:'flex-start',minWidth:0,flexShrink:0},children:[jsx(avatar?'img':'span',{'data-panel-avatar':true,style:{...s.avatar,...(avatar?null:letterTile(s.avatar.width,nameInitial(name))),boxSizing:'border-box',flex:'none',borderColor:statusColor[p.status]},...(avatar?{src:avatar,alt:''}:{children:nameInitial(name)})}),jsxs('div',{style:{minWidth:0,flex:'1 1 auto'},children:[jsx('strong',{style:{display:'block',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',minWidth:0,marginRight:14,fontSize:14,lineHeight:'20px'},children:name}),jsx(ClockedStatusQuote,{storage,ownerKey:'status:'+JSON.stringify([connectionId,p.name]),status:p.status,statusDialog,lastQuotes},JSON.stringify([epoch,activityScopeNow.generation,activation]))]})]}),
    jsx('button',{type:'button','aria-label':tr('common.closePanel'),onClick:()=>select(null),style:{...s.button,position:'absolute',top:5,right:5,width:22,height:22,display:'grid',placeItems:'center',border:0,fontSize:20,lineHeight:1,padding:0},children:'×'}),
    active?jsx(Recent,{owner,phase,completion,marks,panel:{isCurrent,getLiveOwner,rowLayer,dialogActive},projection:p.projection,protocol,settings,retryRoutes:()=>setRouteGeneration(n=>n+1),onOpened:()=>{if(isCurrent())select(null)}},JSON.stringify([connectionId,p.name])):null,
    active?jsx(Launchers,{parentContentRef,owner,ownerName:name,isCurrent,getLiveOwner,isLaunching,beginLaunch,onDismiss:()=>{if(owner&&getLiveOwner(launchDestination(owner)))select(null)},createdProjects,unknownProjects,dialogActive,statusDialog,rowLayer,rowChanges,refreshRowChanges,projectOpen:projectOwner===selectionKey,setProjectOpen:open=>setProjectOwner(open?selectionKey:null),onOpened:()=>{if(isCurrent())select(null)},pending},'launch:'+JSON.stringify([connectionId,p.name,owner?.route])):null
   ]},'panel')]})},p.name)
 })]}),...profiles.filter(p=>p.status==='working'&&selected?.key!==JSON.stringify([connectionId,profile,p.name])).map(p=>jsx(WorkingBubble,{items:railItems.current,name:p.name,clock,identity:JSON.stringify([connectionId,p.name])},'working:'+p.name)),jsx('div',{'data-rail-footer':true,style:{height:railFooterHeight,flexShrink:0,display:'flex',alignItems:'flex-end',justifyContent:'flex-end'},children:completionError?jsx(profile&&rest?'button':'span',{'data-completion-error':true,title:completionError,'aria-label':completionError,...(profile&&rest?{onClick:completion.retry}:{}),style:{...s.button,border:0,flexShrink:0,margin:'0 4px 4px 0',fontSize:12,padding:'1px 3px'},children:'⚠️'}):null})]})})
}
export default {id:'sessioncrew',name:'SessionCrew',defaultEnabled:true,register(ctx){
 pluginI18n=typeof ctx.i18n?.register==='function'&&typeof ctx.i18n?.t==='function'?ctx.i18n:null;pluginI18n?.register(messages)
 const rest=typeof ctx.rest==='function'?(path,opts)=>ctx.rest(path,opts):null
 const subscribe=typeof ctx.onEvent==='function'?ctx.onEvent.bind(ctx):typeof host.onEvent==='function'?host.onEvent.bind(host):null
 const preferences=createPreferences(ctx.storage),lastQuotes=new Map()
 ctx.registerSettingsPage?.({id:'settings',title:'SessionCrew',icon:'account',render:()=>jsx(LocalizedRoot,{children:jsx(Settings,{preferences,rest,subscribe})})})
 if(rest&&sdk.COMPOSER_AREAS?.top&&typeof sdk.useComposerSession==='function'&&composerLabelParts.every(k=>sdk[k]))ctx.register({id:'composer-label',area:sdk.COMPOSER_AREAS.top,render:()=>jsx(LocalizedRoot,{children:jsx(ComposerLabel,{rest,subscribe})})})
 // ⌘B folds everything left of the main column, and only placement 'main' is exempt; but 'main' also accepts
 // dragged sessions. So the rail is 'main' only while the native list is off screen, and 'left' otherwise.
 // As a lone main pane it would gain a tab strip and answer ⌘W (which disables the plugin): veto both.
 // `order` keeps the workspace first (the host anchors adoption on the first main pane), and one `render`
 // reference keeps the rail mounted across re-registration.
 const renderRail=()=>jsx(LocalizedRoot,{children:jsx(DialogRestContext.Provider,{value:rest,children:jsx(Rail,{storage:ctx.storage,rest,preferences,lastQuotes,subscribe})})})
 const registerRail=placement=>ctx.register({id:'rail',area:'panes',title:'SessionCrew',order:1000,data:{placement,headerVeto:true,uncloseable:true,dock:{pane:'workspace',pos:'left'},width:railWidth,minWidth:railWidth,maxWidth:railWidth},render:renderRail})
 const nativeList=typeof host.paneVisibility==='function'?host.paneVisibility('sessions'):null
 registerRail(nativeList?.get()?'left':'main')
 if(nativeList){let shown=nativeList.get();const stop=nativeList.subscribe(()=>{const next=nativeList.get();if(next===shown)return;shown=next;registerRail(next?'left':'main')});ctx.onDispose?.(stop)}
}}
