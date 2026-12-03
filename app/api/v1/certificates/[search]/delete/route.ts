import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { withRouteAccess } from "@/lib/security/route-access";
import { connectToDatabase } from "@/lib/mongodb";
import Certificate from "@/lib/models/CertificateModel";
import GateKeeper from "@/lib/security/gatekeeper";
import { actorFrom, PURGE_AFTER_DAYS, revokeCertificates } from "@/lib/certificates/lifecycle";
export const DELETE=withRouteAccess(async(request:NextRequest,{params}:{params:Promise<{search:string}>})=>{
 const {search}=await params;if(!/^[a-f0-9]{24}$/i.test(search))return Response.json({message:"Código inválido."},{status:400});
 const actor=await new GateKeeper(request).identifyAdmin();await connectToDatabase();
 if(!(await Certificate.exists({_id:search})))return Response.json({message:"Certificado não encontrado."},{status:404});
 const session=await mongoose.startSession();
 try {await session.withTransaction(()=>revokeCertificates({_id:search},actorFrom(actor),session));
  return Response.json({message:`Certificado retirado da consulta. Pode ser restaurado por ${PURGE_AFTER_DAYS} dias; depois é apagado de vez.`});}
 finally{await session.endSession();}
});
