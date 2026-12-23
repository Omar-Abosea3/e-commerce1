import qrCode from "qrcode";

export class QrCodeService {
    generate({ data = "" } = {}) {
        return qrCode.toDataURL(JSON.stringify(data), { errorCorrectionLevel: "H" });
    }
}

export default QrCodeService;
