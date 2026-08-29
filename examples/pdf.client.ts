import { Injectable, Logger } from "@nestjs/common";

/**
 * Клиент kit-ms-pdf. Копируется в бэкенд как `src/libs/pdf/pdf.service.ts`.
 *
 * Обрати внимание на две вещи:
 *
 * 1. Метод возвращает `Buffer`, но вызывать его из HTTP-обработчика нельзя:
 *    рендер занимает секунды. Правильный путь — job в очереди, результат
 *    в бакет, пользователю ссылка. См. kit-ms-upload.
 * 2. Таймаут задан явно и МЕНЬШЕ, чем `--api-timeout` у сервиса. Иначе
 *    висящий рендер держит и наш процесс тоже.
 */
@Injectable()
export class PdfService {
	private readonly logger = new Logger(PdfService.name);
	private readonly baseUrl = process.env.PDF_SERVICE_URL ?? "http://localhost:3001";

	async fromHtml(
		html: string,
		assets: Array<{ name: string; content: Buffer; type: string }> = [],
	): Promise<Buffer> {
		const form = new FormData();
		// Имя ровно `index.html` — иначе Gotenberg отвечает 400 без пояснений.
		form.append("files", new Blob([html], { type: "text/html" }), "index.html");

		for (const asset of assets) {
			form.append(
				"files",
				new Blob([new Uint8Array(asset.content)], { type: asset.type }),
				asset.name,
			);
		}

		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 45_000);

		try {
			const response = await fetch(`${this.baseUrl}/forms/chromium/convert/html`, {
				method: "POST",
				body: form,
				signal: controller.signal,
			});

			if (!response.ok) {
				throw new Error(
					`gotenberg ${response.status}: ${(await response.text()).slice(0, 200)}`,
				);
			}

			return Buffer.from(await response.arrayBuffer());
		} finally {
			clearTimeout(timer);
		}
	}
}
