# 文物病害线图绘制系统

本项目是一个本地离线运行的文物病害线图制图工具，面向文物保护记录、修复作业、病害调查和课程作业。推荐流程是：上传照片作参考，手绘器物轮廓，人工标注病害，最后导出黑白模板 PNG 或分层 PSD。

## 快速启动

开发模式：

```bash
npm install
npm run dev
```

本地生产预览：

```bash
npm run build
npm run start:local
```

也可以双击 `启动项目开关.bat`。启动开关会优先运行 `dist` 里的生产构建；如果没有构建产物，会自动执行 `npm run build`。端口从 `5173-5180` 自动选择，避免打开到其他本地项目。

## 核心能力

- 上传 JPG、PNG、WEBP 文物照片，原图作为参考层保留。
- 手绘轮廓层固定黑色实线，适合正式黑白出图。
- 病害类型独立分层，支持符号、线型和填充区分。
- 支持自由画笔、多边形、直线、矩形、文字、橡皮擦、选择移动、缩放。
- 基础形状自动规整支持近似圆、矩形、正方形和直线，并可还原手绘。
- 自动线图保留为辅助参考，不作为默认模板输出依据。
- 支持 PNG、SVG、普通分层 PSD、模板 PNG、模板 PSD。
- 支持工程 JSON 保存、V1/V2/V3 导入兼容、本地草稿自动恢复。

## 正式出图流程

1. 上传文物照片。
2. 点击 `手绘轮廓`，描出器物外轮廓、孔洞、边界和主要结构线。
3. 在右侧选择病害类型，使用画笔、多边形或标识工具记录病害。
4. 点击 `模板预览`，填写文物名称、制图单位、日期和绘制人员。
5. 微调主体缩放和位置，确认黑白模板效果。
6. 导出 `模板 PNG` 或 `模板 PSD`。

模板导出默认不包含原始照片，也不会把自动线图写入最终模板。

## PSD 分层说明

普通 PSD 用于继续编辑完整工作区，可包含原图层、自动线图层、手绘轮廓层、病害层、文字层和图例层。

模板 PSD 用于正式黑白图，固定包含：

- `00_Template Base / 基础模板`
- `Manual Object Outline / 手绘轮廓层`
- 实际使用的病害标注层
- `Text Labels / 文字标注层`
- `Legend / 图例层（参考模板）`
- `Template Info / 制图信息`

PSD 使用 `ag-psd` 写入。矢量对象会栅格化到各自透明图层，但不会把所有病害合并成一张图。

## 工程文件与数据安全

工程 JSON 当前格式为 `ProjectFileV3`，包含：

- `schemaVersion`
- `appVersion`
- `createdAt`
- `updatedAt`
- `project`
- `exportOptions`

应用会自动迁移旧版工程文件，并对图片 base64、画布尺寸、图层、病害 key、标注坐标和导出设置做基础校验。最近工程会保存到浏览器 `localStorage`，仅用于本机恢复，不会上传到网络。

## 质量检查

不引入额外测试框架，使用 TypeScript 构建和项目内置 Node 脚本做质量门禁：

```bash
npm run build
npm run lint
npm run format:check
npm run test:unit
npm run test:psd
npm run test:export
npm run test:e2e
npm run test:quality
npm run test:all
```

其中：

- `lint` 检查生产源码中是否残留 `window.alert`、`window.prompt`、`as any`、`TODO/FIXME`。
- `format:check` 检查基础格式问题。
- `test:unit` 检查项目格式、迁移、导出校验和形状规整核心契约。
- `test:psd` 生成最小 PSD，验证 `ag-psd` 写入链路。
- `test:export` 检查导出层名、Promise 化和校验契约。
- `test:e2e` 检查主流程入口、草稿恢复、文本弹窗和导出作业状态。
- `test:quality` 扫描乱码和关键 UI/导出入口。

## 文档

- `docs/EXPORT_SPEC.md`：模板 PNG/PSD 和图层结构规范。
- `docs/QA.md`：自动检查和手工验收清单。

## 已知限制

- 本项目是本地离线工具，不包含账号、权限、多用户协作或云端存储。
- PSD 中的标注对象保留为分层栅格，不保留 Photoshop 矢量路径。
- 自动线图是辅助功能，正式病害记录仍应人工绘制和复核。
- 浏览器处理超大图片可能变慢；应用会提示文件体积风险，但不会压缩原始工程图片。
