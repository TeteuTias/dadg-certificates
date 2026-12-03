import mongoose, { Schema, Model } from 'mongoose';
import { IEventCertificate } from './EventCertificateModel';
import { ObjectId } from 'mongodb';
import type { StyleOverrides } from '@/lib/certificates/style-overrides';

// Interface para o documento do usuário
export interface ICertificate {
    _id: ObjectId;
    ownerName: string;
    profileId?: ObjectId;
    participantId?: ObjectId;
    ownerCpf: string | null;
    eventName: string;
    ownerEmail: string | null;
    certificateHours: string;
    certificatePath?: string;
    frontTopperText?: string;
    frontBottomText?: string;
    eventId: ObjectId;
    isReady?: boolean;
    revokedAt?: Date;
    // Excluído pelo painel: apagado de vez pelo cron depois desta data (lib/certificates/lifecycle.ts).
    purgeAfter?: Date;
    readyBeforeRevoke?: boolean;
    styleOverrides?: StyleOverrides;
    onlyImage?: boolean;
    verse: {
        showVerse: boolean;
        topperText?: string;
        bottomText?: string;
        headers?: string[];
        rows?: [string[]];
    };
}
export interface ICertificateWithEventPopulate extends Omit<ICertificate, 'eventId'> {
    eventId: IEventCertificate;
}

// Definição do schema do usuário
const CertificateSchema: Schema<ICertificate> = new Schema(
    {
        revokedAt: Date,
        purgeAfter: Date,
        readyBeforeRevoke: Boolean,
        styleOverrides: Schema.Types.Mixed,
        profileId: { type: Schema.Types.ObjectId, ref: "UserProfile" },
        participantId: { type: Schema.Types.ObjectId, ref: "EventParticipant" },
        ownerName: { type: String, required: true },
        ownerCpf: { type: String, required: true },
        eventName: { type: String, required: true },
        ownerEmail: { type: String, required: true },
        frontTopperText: { type: String },
        frontBottomText: { type: String },
        certificateHours: { type: String, required: true },
        certificatePath: { type: String, required: false },
        isReady: { type: Boolean, required: false, default: false },
        eventId: { type: Schema.Types.ObjectId, required: true, ref: "EventCertificate" },
        onlyImage: { type: Boolean, required: false, default: false },
        verse: {
            showVerse: { type: Boolean, default: false },
            topperText: { type: String, required: false },
            bottomText: { type: String, required: false },
            headers: { type: [String], required: false },
            rows: { type: [[String]], required: false }
        }

    },
    { timestamps: true, collection: "certificates.datails" }
);

// Criação do modelo com Mongoose
const CertificateModel: Model<ICertificate> = mongoose.models.Certificate || mongoose.model<ICertificate>('Certificate', CertificateSchema);

export default CertificateModel;