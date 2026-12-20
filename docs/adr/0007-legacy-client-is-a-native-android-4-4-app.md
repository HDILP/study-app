# legacy 端是 Android 4.4 原生应用

legacy 端是手写的原生 Android 应用，只用系统自带的界面与存储组件，目标是 Android 4.4（API 19）。目前没有任何跨平台框架还支持 API 19，而现代 AndroidX 库的最低要求已经高于它。

## Consequences

工具链冻结在旧版本；数据库只能用 SQLite 3.7.11 支持的语法子集；应用只能侧载安装。
