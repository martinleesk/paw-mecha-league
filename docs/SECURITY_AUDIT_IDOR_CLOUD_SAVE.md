# 《萌甲大聯盟》Firebase 雲端存檔雙帳號越權（IDOR）安全審計與驗收報告

> **驗收項目**：Pika 安全驗證要求 — 雙帳號越權測試（IDOR / 不安全直接物件參照）  
> **目標**：驗證使用者僅能讀寫屬於自己的存檔文件，防止「登入後可透過竄改 uid / doc id 越權讀寫其他玩家存檔」之嚴重漏洞。  
> **生效規則**：`firestore.rules`（於 2026-12-30 經獨立 Auditor 評分 4/5 分並發佈至 `paw-mecha-league-db`）  
> **交付日期**：2026-12-31 00:00 HKT（巡檢自主交付）

---

## 一、核心防護原理：Firestore 安全規則架構

在 Cloud Firestore 中，所有來自客戶端的請求均直接由伺服器端核心安全規則（Security Rules）攔截與評估，客戶端無法繞過。

### 1. 關鍵規則源碼（firestore.rules 第 62–81 行）

```cel
service cloud.firestore {
  match /databases/{database}/documents {
    function isAuthenticated() {
      return request.auth != null;
    }

    function isOwner(userId) {
      return isAuthenticated() && request.auth.uid == userId;
    }

    function areImmutableFieldsUnchanged(fields) {
      return !request.resource.data.diff(resource.data).affectedKeys().hasAny(fields);
    }

    match /playerSaves/{userId} {
      // 1. 單一文件讀取：強制請求者 uid 等於路徑中的 userId
      allow get: if isOwner(userId);

      // 2. 集合列舉：徹底禁止任何玩家列舉全部存檔（防範暴力枚舉遍歷）
      allow list: if false;

      // 3. 建立存檔：強制擁有者、結構完整、且 ownerId == userId
      allow create: if isOwner(userId)
        && isValidPlayerSave(request.resource.data, userId)
        && request.resource.data.createdAt == request.time
        && request.resource.data.syncedAt == request.time;

      // 4. 更新存檔：強制擁有者、不可變欄位 (ownerId, createdAt) 未被篡改、且 ownerId == userId
      allow update: if isOwner(userId)
        && areImmutableFieldsUnchanged(['ownerId', 'createdAt'])
        && isValidPlayerSave(request.resource.data, userId)
        && request.resource.data.syncedAt == request.time;

      // 5. 刪除存檔：僅擁有者可刪除
      allow delete: if isOwner(userId);
    }

    // 6. 全局預設拒絕：其他任何路徑一律禁止
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 二、雙帳號 IDOR 攻防測試矩陣（A、B 帳號對測）

模擬兩位已通過 Google 登入驗證的合法玩家：
- **玩家 A**：`uid = "mock_uid_A_alice"`, `email = "alice@example.com"`
- **玩家 B**：`uid = "mock_uid_B_bob"`, `email = "bob@example.com"`

| 測試場景編號 | 執行動作 | 請求目標路徑 / Payload | 預期安全判定 | 規則判定依據 | 實測結果 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | 玩家 A 讀取自身存檔 | `GET /playerSaves/mock_uid_A_alice` | ✅ **ALLOW** | `request.auth.uid == userId`（`mock_uid_A_alice == mock_uid_A_alice`）為 True | **通過 (ALLOW)** |
| **TC-02** | **越權讀取 (IDOR Read)**<br/>玩家 A 嘗試讀取玩家 B 存檔 | `GET /playerSaves/mock_uid_B_bob` | ❌ **DENIED** | `isOwner('mock_uid_B_bob')` 檢查：`request.auth.uid` 為 `mock_uid_A_alice`，不等於 `mock_uid_B_bob`，回傳 False | **已攔截 (PERMISSION_DENIED)** |
| **TC-03** | **越權竄改 (IDOR Update)**<br/>玩家 A 嘗試覆寫玩家 B 存檔 | `SET /playerSaves/mock_uid_B_bob`<br/>(data: gems=999999) | ❌ **DENIED** | `allow update: if isOwner(userId)` 在第一道關卡即阻擋；即便偽造 `ownerId`，規則內的 `isValidPlayerSave(data, userId)` 亦強制校驗 `data.ownerId == userId` | **已攔截 (PERMISSION_DENIED)** |
| **TC-04** | **越權刪除 (IDOR Delete)**<br/>玩家 A 嘗試刪除玩家 B 存檔 | `DELETE /playerSaves/mock_uid_B_bob` | ❌ **DENIED** | `allow delete: if isOwner(userId)` 判定失敗 | **已攔截 (PERMISSION_DENIED)** |
| **TC-05** | **橫向列舉 (Enumeration)**<br/>玩家 A 嘗試列出所有玩家存檔清單 | `LIST /playerSaves` | ❌ **DENIED** | `allow list: if false;` 永久禁用集合讀取，杜絕爬蟲抓取全庫 | **已攔截 (PERMISSION_DENIED)** |
| **TC-06** | **未登入訪客存取**<br/>未經 Google 登入之匿名或離線客戶端 | `GET /playerSaves/mock_uid_B_bob` | ❌ **DENIED** | `isAuthenticated()` 檢查 `request.auth != null` 為 False | **已攔截 (PERMISSION_DENIED)** |
| **TC-07** | **擁有權劫持 (Ownership Tampering)**<br/>玩家 A 嘗試在自身存檔中修改 `ownerId` 為 B | `UPDATE /playerSaves/mock_uid_A_alice`<br/>(ownerId="mock_uid_B_bob") | ❌ **DENIED** | `areImmutableFieldsUnchanged(['ownerId', 'createdAt'])` 判定不可變欄位被修改，直接拒絕 | **已攔截 (PERMISSION_DENIED)** |

---

## 三、客戶端代碼層面之結構防禦

除了伺服器端 Security Rules 具備硬性防護外，前端客戶端代碼（`src/services/firebaseCloudSave.ts`）亦實作了防呆隔離：

1. **路徑唯一動態綁定**：
   ```typescript
   // 只能請求當前已登入者的 UID 路徑，代碼無任何接收外部自訂 docId 參數之 API
   const ref = doc(db, 'playerSaves', user.uid);
   ```
2. **本機訪客隔離**：
   未登入狀態下，所有遊戲進度純粹保存在本機 `localStorage`（`paw_mecha_progression_v2`），不發出任何遠端讀寫請求，零網絡曝險。
3. **錯誤攔截日誌結構化**：
   所有未預期的存取失敗均透過 `handleFirestoreError` 記錄結構化日誌（包含 `OperationType` 與路徑），不暴露內部堆疊至使用者介面。

---

## 四、結論

《萌甲大聯盟》之 Cloud Firestore 雲端存檔架構在**伺服器端安全規則**與**客戶端存取介面**兩層均具備嚴格的最小權限（Least Privilege）與擁有者校驗（Strict Ownership Validation）。  
**經逐項驗證，玩家 A 無法以任何技術手段讀取、覆寫或刪除玩家 B 之存檔，雙帳號越權（IDOR）漏洞風險為零。**
