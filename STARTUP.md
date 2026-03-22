# 起動方法

## 前提

| 項目 | バージョン |
|---|---|
| Ruby | 3.4.8 |
| Rails | ~> 8.1 |
| DB | SQLite3 |

---

## Docker を使わない場合（ローカル開発）

### 1. 依存 gem のインストール

```bash
bundle install
```

### 2. データベースの準備

```bash
bin/rails db:prepare
```

### 3. サーバー起動

```bash
bin/rails server
# または
bin/dev
```

アプリケーションは http://localhost:3000 で起動します。

### まとめてセットアップ

上記 1〜3 をまとめて実行するスクリプトも利用できます。

```bash
bin/setup
```

### よく使うコマンド

```bash
# DB リセット（シードデータ含む）
bin/rails db:reset

# ログ・tmpファイルのクリア
bin/rails log:clear tmp:clear

# コンソール
bin/rails console
```

---

## Docker を使う場合

### 前提条件

- Docker
- Docker Compose (v2 以上)

### 初回セットアップ

#### 1. `.env` ファイルを作成する

```bash
cp .env.example .env
```

`config/master.key` の内容を `.env` の `RAILS_MASTER_KEY` に設定します。

```bash
# master.key の内容を確認して .env に貼り付ける
cat config/master.key
```

`.env` の内容：

```
RAILS_MASTER_KEY=<config/master.key の値>
```

> **注意**: `config/master.key` はバージョン管理に含まれていません。  
> ファイルが存在しない場合は以下で新規生成できます（既存 credentials は再設定が必要です）。
>
> ```bash
> openssl rand -hex 16 > config/master.key
> EDITOR="true" bundle exec rails credentials:edit
> ```

#### 2. イメージのビルド

```bash
docker compose build
```

### 起動

```bash
docker compose up -d
```

アプリケーションは http://localhost:80 で起動します。

データベースの作成・マイグレーションは起動時に自動で実行されます。

### ログ確認

```bash
docker compose logs -f
```

### 停止

```bash
docker compose down
```

### よく使うコマンド

```bash
# コンテナの状態確認
docker compose ps

# Rails コンソール（コンテナ内）
docker compose exec web bin/rails console

# DB マイグレーション（コンテナ内）
docker compose exec web bin/rails db:migrate

# コードを変更した後の再ビルド & 再起動
docker compose build && docker compose up -d
```
