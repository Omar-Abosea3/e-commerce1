import axios from "axios";

export class ImageRecognitionService {
    constructor() {
        this.endpoint = "https://a653-197-121-178-217.ngrok-free.app/predictTourismAPI";
    }

    async predict(image, file) {
        const formData = new FormData();
        const blob = new Blob([image], { type: file.mimetype });
        formData.append("image", blob, file.originalname);

        const { data } = await axios.post(this.endpoint, formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
        return data;
    }
}

export default ImageRecognitionService;
