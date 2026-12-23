import PDFDocument from "pdfkit";

export default class Invoice {
    constructor(invoice) {
        this.doc = new PDFDocument({ size: "A4", margin: 50 });
        this.invoice = invoice;
    }

    createInvoice() {
        this.generateHeader();
        this.generateCustomerInformation();
        this.generateInvoiceTable();
        this.generateFooter();

        this.doc.end();
        return this.doc;
    }

    generateHeader() {
        this.doc
            .image("cld-sample-4.jpeg", 50, 45, { width: 50 })
            .fillColor("#444444")
            .fontSize(20)
            .text("State-Managers", 110, 57)
            .fillColor("#09c")
            .fontSize(10)
            .text("State-Managers", 200, 50, { align: "right" })
            .text("6 tahrir street", 200, 65, { align: "right" })
            .text("Cairo,Egypt", 200, 80, { align: "right" })
            .moveDown();
    }

    generateCustomerInformation() {
        this.doc.fillColor("#444444").fontSize(20).text("Invoice", 50, 160);
        this.generateHr(185);
        const customerInformationTop = 200;
        this.doc
            .fontSize(10)
            .text("Order Code:", 50, customerInformationTop)
            .font("Helvetica-Bold")
            .text(this.invoice.orderCode, 150, customerInformationTop)
            .font("Helvetica")
            .text("Invoice Date:", 50, customerInformationTop + 30)
            .text(
                this.formatDate(new Date(this.invoice.date)),
                150,
                customerInformationTop + 30,
            )
            .font("Helvetica-Bold")
            .text(this.invoice.shipping.name, 300, customerInformationTop)
            .font("Helvetica")
            .text(this.invoice.shipping.address, 300, customerInformationTop + 15)
            .text(
                this.invoice.shipping.city +
                    ", " +
                    this.invoice.shipping.state +
                    ", " +
                    this.invoice.shipping.country,
                300,
                customerInformationTop + 30,
            )
            .moveDown();
        this.generateHr(252);
    }

    generateHr(y) {
        this.doc
            .strokeColor("#aaaaaa")
            .lineWidth(1)
            .moveTo(50, y)
            .lineTo(550, y)
            .stroke();
    }

    formatCurrency(cents) {
        return cents + "EGP";
    }

    formatDate(date) {
        const day = date.getDate();
        const month = date.getMonth() + 1;
        const year = date.getFullYear();

        return year + "/" + month + "/" + day;
    }

    generateInvoiceTable() {
        let i;
        const invoiceTableTop = 330;

        this.doc.font("Helvetica-Bold");
        this.generateTableRow(
            invoiceTableTop,
            "Item",
            "Unit Cost",
            "Quantity",
            "Line Total",
        );
        this.generateHr(invoiceTableTop + 20);
        this.doc.font("Helvetica");

        for (i = 0; i < this.invoice.items.length; i++) {
            const item = this.invoice.items[i];
            const position = invoiceTableTop + (i + 1) * 30;
            this.generateTableRow(
                position,
                item.title, // product title
                this.formatCurrency(item.price), // product price
                item.quantity, // product quantity
                this.formatCurrency(item.finalPrice), // product final price
            );

            this.generateHr(position + 20);
        }

        const subtotalPosition = invoiceTableTop + (i + 1) * 30;
        this.generateTableRow(
            subtotalPosition,
            "",
            "",
            "Subtotal",
            "",
            this.formatCurrency(this.invoice.suTotal), // orderSubTotal
        );

        const paidToDatePosition = subtotalPosition + 20;
        this.generateTableRow(
            paidToDatePosition,
            "",
            "",
            "Paid Amount",
            "",
            this.formatCurrency(this.invoice.paidAmount), // orderPaidAmount
        );

        this.doc.font("Helvetica");
    }

    generateFooter() {
        this.doc
            .fontSize(10)
            .text(
                "Payment is due within 15 days. Thank you for your business.",
                50,
                780,
                { align: "center", width: 500 },
            );
    }

    generateTableRow(y, item, description, unitCost, quantity, lineTotal) {
        this.doc
            .fontSize(10)
            .text(item, 50, y)
            .text(description, 150, y)
            .text(unitCost, 280, y, { width: 90, align: "right" })
            .text(quantity, 370, y, { width: 90, align: "right" })
            .text(lineTotal, 0, y, { align: "right" });
    }
}
