# Changelog

## [1.1.0](https://github.com/xishaoji/lucky-draw/compare/v1.0.1...v1.1.0) (2027-01-02)


### 新功能

* 导入归档（上传 zip 或从列表恢复），导入前自动备份当前数据；归档包含特别奖照片 ([2354ecd](https://github.com/xishaoji/lucky-draw/commit/2354ecdd0c72f63a011219c157ce660b8a9a9c28))


### 修复

* 写盘前 fsync 并保留上一版 db.json.bak；db.json 损坏时启动自动改用备份 ([397976a](https://github.com/xishaoji/lucky-draw/commit/397976acf3f11eae74d010e1054c60f08662d565))
* 手机端后台表格改为横向滑动不换行；手机竖屏打开大屏时提示横屏或用电脑 ([caaa893](https://github.com/xishaoji/lucky-draw/commit/caaa893535ca6863b403d1c7fd13cf393cb23f2d))
* 浏览器原生弹窗全部换成页面内对话框（后台确认、签到页提示、大屏口令） ([edeee08](https://github.com/xishaoji/lucky-draw/commit/edeee089537d6d7b57a44f84ad0137acdb743973))
