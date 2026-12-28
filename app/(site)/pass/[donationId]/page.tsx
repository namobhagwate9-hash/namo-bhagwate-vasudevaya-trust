import type { Metadata } from "next";
import Link from "next/link";
import { Download, Calendar, Clock, MapPin, Phone, CheckCircle2, FileX2, Award, Printer, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { certificateKey } from "@/lib/server/certificate";
import { prisma } from "@/lib/server/prisma";
import { donationCategory } from "@/lib/server/donation-category";
import { publicBaseUrl } from "@/lib/server/donation";
import { donationIdSchema } from "@/lib/validation/donation";
import { formatINR, planForProgram, membershipValidUntil, MEMBERSHIP_PLANS } from "@/lib/donation-config";
import { getCurrentUser } from "@/lib/server/user-auth";
import { getAdmin } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: "Official Digital Pass | Namo Bhagwate Vasudevaya Trust",
  robots: { index: false, follow: false },
};

export default async function EventPassPage({
  params,
  searchParams,
}: {
  params: Promise<{ donationId: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { donationId } = await params;
  const { k = "" } = await searchParams;

  const validId = donationIdSchema.safeParse(donationId).success;
  const donation = validId
    ? await prisma.donation.findUnique({ where: { donationId } })
    : null;

  if (!donation) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center bg-white p-8 rounded-2xl border border-[#E7D8C8] shadow-sm space-y-4">
          <FileX2 className="w-12 h-12 text-[#B3261E] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold text-[#2B201A]">Pass Not Found</h1>
          <p className="text-sm text-[#2B201A]/70">
            This digital pass link is invalid or expired. Please check your confirmation email or contact the Trust.
          </p>
        </div>
      </div>
    );
  }

  const [currentUser, admin] = await Promise.all([
    getCurrentUser().catch(() => null),
    getAdmin().catch(() => null),
  ]);

  const isOwner = Boolean(
    currentUser &&
      (currentUser.email.toLowerCase() === donation.donorEmail.toLowerCase() ||
        (currentUser.phone && donation.donorMobile && currentUser.phone === donation.donorMobile))
  );
  const isAdmin = Boolean(admin);
  const keyMatches = Boolean(k && k === certificateKey(donation));

  if (!keyMatches && !isOwner && !isAdmin) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center bg-white p-8 rounded-2xl border border-[#E7D8C8] shadow-sm space-y-4">
          <FileX2 className="w-12 h-12 text-[#B3261E] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold text-[#2B201A]">Pass Not Found</h1>
          <p className="text-sm text-[#2B201A]/70">
            This digital pass link is invalid or expired. Please check your confirmation email or contact the Trust.
          </p>
        </div>
      </div>
    );
  }

  if (donation.status !== "VERIFIED") {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center bg-white p-8 rounded-2xl border border-[#E7D8C8] shadow-sm space-y-4">
          <Clock className="w-12 h-12 text-[#B8893E] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold text-[#2B201A]">Pass Pending Approval</h1>
          <p className="text-sm text-[#2B201A]/70">
            Your payment is currently being verified by the Trust. Your official pass will be issued and emailed once approved.
          </p>
        </div>
      </div>
    );
  }

  const effectiveKey = keyMatches ? k : certificateKey(donation);
  const category = await donationCategory(donation);

  // If this is a MEMBERSHIP payment, render the Devotee Member Digital Pass
  if (donation.type === "MEMBERSHIP" || category.kind === "membership") {
    let plan = planForProgram(donation.program);
    try {
      const memberRecord = await prisma.member.findFirst({
        where: {
          OR: [
            { email: donation.donorEmail },
            { email: donation.donorEmail.toLowerCase() },
            ...(donation.donorMobile ? [{ phone: donation.donorMobile }] : []),
          ],
        },
        select: { tier: true },
      });
      if (memberRecord && memberRecord.tier && memberRecord.tier !== "FREE") {
        const updatedPlan = MEMBERSHIP_PLANS.find((p) => p.id === memberRecord.tier.toLowerCase());
        if (updatedPlan) plan = updatedPlan;
      } else {
        const userRecord = await prisma.user.findFirst({
          where: {
            OR: [
              { email: donation.donorEmail },
              { email: donation.donorEmail.toLowerCase() },
              ...(donation.donorMobile ? [{ phone: donation.donorMobile }] : []),
            ],
          },
          select: { membershipTier: true },
        });
        if (userRecord && userRecord.membershipTier && userRecord.membershipTier !== "FREE") {
          const updatedPlan = MEMBERSHIP_PLANS.find((p) => p.id === userRecord.membershipTier?.toLowerCase());
          if (updatedPlan) plan = updatedPlan;
        }
      }
    } catch {
      // fallback
    }
    const startDate = donation.verifiedAt ?? donation.createdAt;
    const expiry = membershipValidUntil(plan, startDate);
    const validStr = expiry
      ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(expiry)
      : "Lifetime Patron";
    const issuedStr = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(startDate);
    const passVerifyUrl = `${publicBaseUrl()}/pass/${donation.donationId}?k=${effectiveKey}`;
    const certUrl = `/certificate/${donation.donationId}?k=${effectiveKey}`;

    const tierThemes = {
      basic: {
        cardBg: "bg-[#FFFDF8] border-2 border-[#E7D8C8]",
        headerBg: "bg-[#2B201A] text-white border-b-2 border-[#E7D8C8]",
        crestPill: "bg-white/10 text-[#E7D8C8] border-[#E7D8C8]/30",
        subHeader: "text-[#E7D8C8]",
        badgeClass: "bg-[#E86F1D] text-white",
        subtitleClass: "text-[#6B5B4E]",
        infoBox: "bg-[#FBF2E7] border border-[#E7D8C8]",
        labelClass: "text-[#6B5B4E]",
        valueClass: "text-[#2B201A]",
        idClass: "text-[#2F5A43]",
        validClass: "text-[#B4531A]",
        qrBox: "bg-white border border-[#E7D8C8]",
        qrLabel: "text-[#6B5B4E]",
        privCard: "bg-white border border-[#E7D8C8]",
        privText: "text-[#2B201A]/85",
        footerBar: "bg-[#FBF2E7] border-t border-[#E7D8C8] text-[#6B5B4E]",
      },
      silver: {
        cardBg: "bg-gradient-to-br from-[#FFFFFF] via-[#F8FAFC] to-[#E2E8F0] border-2 border-[#94A3B8]",
        headerBg: "bg-gradient-to-r from-[#1E293B] via-[#334155] to-[#1E293B] text-white border-b-2 border-[#CBD5E1]",
        crestPill: "bg-white/15 text-[#E2E8F0] border-[#CBD5E1]/40",
        subHeader: "text-[#CBD5E1]",
        badgeClass: "bg-gradient-to-r from-[#475569] to-[#1E293B] text-white border border-[#94A3B8]/50",
        subtitleClass: "text-[#475569]",
        infoBox: "bg-white/90 border border-[#CBD5E1] shadow-xs",
        labelClass: "text-[#64748B]",
        valueClass: "text-[#0F172A]",
        idClass: "text-[#0F766E]",
        validClass: "text-[#334155]",
        qrBox: "bg-white border-2 border-[#94A3B8]",
        qrLabel: "text-[#475569]",
        privCard: "bg-white/90 border border-[#CBD5E1]",
        privText: "text-[#1E293B]/85",
        footerBar: "bg-[#E2E8F0]/70 border-t border-[#CBD5E1] text-[#475569]",
      },
      gold: {
        cardBg: "bg-gradient-to-br from-[#FFFDF7] via-[#FEF9E7] to-[#FDE68A]/35 border-[3px] border-[#D4AF37]",
        headerBg: "bg-gradient-to-r from-[#5A3410] via-[#92400E] to-[#5A3410] text-white border-b-[3px] border-[#D4AF37]",
        crestPill: "bg-[#FBBF24]/20 text-[#FDE68A] border-[#FBBF24]/50",
        subHeader: "text-[#FDE68A]",
        badgeClass: "bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#B45309] text-white border border-[#FDE68A]/60",
        subtitleClass: "text-[#92400E]",
        infoBox: "bg-white/95 border-2 border-[#E6C665] shadow-sm",
        labelClass: "text-[#92400E]/80",
        valueClass: "text-[#2B201A]",
        idClass: "text-[#14532D]",
        validClass: "text-[#B45309]",
        qrBox: "bg-white border-2 border-[#D4AF37] shadow-xs",
        qrLabel: "text-[#92400E]",
        privCard: "bg-white/95 border border-[#E6C665]",
        privText: "text-[#2B201A]/90",
        footerBar: "bg-[#FEF3C7]/60 border-t border-[#E6C665] text-[#78350F]",
      },
      platinum: {
        cardBg: "bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0B1120] border-[3px] border-[#E2E8F0] text-white",
        headerBg: "bg-gradient-to-r from-[#020617] via-[#14532D] to-[#020617] text-white border-b-2 border-[#FBBF24]/70",
        crestPill: "bg-[#FBBF24]/20 text-[#FDE68A] border-[#FBBF24]/60",
        subHeader: "text-[#E2E8F0]",
        badgeClass: "bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706] text-[#0F172A] font-extrabold border border-white/40",
        subtitleClass: "text-[#FDE68A]",
        infoBox: "bg-white/10 backdrop-blur-sm border border-white/20 shadow-inner",
        labelClass: "text-[#94A3B8]",
        valueClass: "text-white",
        idClass: "text-[#34D399]",
        validClass: "text-[#FBBF24]",
        qrBox: "bg-white border-2 border-[#FBBF24] shadow-md",
        qrLabel: "text-[#0F172A]",
        privCard: "bg-white/10 border border-white/15",
        privText: "text-[#E2E8F0]",
        footerBar: "bg-black/30 border-t border-white/15 text-[#CBD5E1]",
      },
    } as const;

    const theme = tierThemes[(plan.id as keyof typeof tierThemes) || "basic"] ?? tierThemes.basic;

    return (
      <section className="section-py bg-[#FFF9F2] min-h-screen py-10">
        <div className="max-w-2xl mx-auto px-4 space-y-6">
          {/* Top Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-[#E7D8C8] shadow-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2F5A43]/10 text-[#2F5A43] text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified Trust Member</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Link href={certUrl} className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5 shadow-xs">
                <Award className="w-4 h-4" />
                <span>View Certificate</span>
              </Link>
            </div>
          </div>

          {/* The Devotee Digital Pass Card (Tier-Styled) */}
          <div className={`${theme.cardBg} rounded-3xl shadow-xl overflow-hidden relative`}>
            {/* Header Banner */}
            <div className={`${theme.headerBg} p-6 sm:p-7 text-center relative overflow-hidden`}>
              <div className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-widest mb-1.5 border ${theme.crestPill}`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Official Devotee Pass</span>
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-wide">
                NAMO BHAGWATE VASUDEVAYA TRUST
              </h1>
              <p className={`text-xs font-serif mt-1 ${theme.subHeader}`}>
                आश्रम सेवा, सत्संग एवं वार्षिक अधिवेशन डिजिटल भक्त पत्र
              </p>
            </div>

            {/* Pass Body */}
            <div className="p-6 sm:p-8 space-y-6">
              {/* Member Tier */}
              <div className="text-center space-y-1 pb-4 border-b border-current/10">
                <span className={`inline-block px-4 py-1.5 text-xs font-bold rounded-lg uppercase tracking-wider mb-1 shadow-xs ${theme.badgeClass}`}>
                  {plan.name}
                </span>
                <p className={`text-sm font-semibold ${theme.subtitleClass}`}>
                  {plan.title} • {plan.badge}
                </p>
              </div>

              {/* Devotee Info & QR Code */}
              <div className={`grid grid-cols-1 sm:grid-cols-3 gap-6 items-center p-5 rounded-2xl ${theme.infoBox}`}>
                <div className="sm:col-span-2 space-y-3">
                  <div>
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${theme.labelClass}`}>
                      Devotee / Member Name
                    </p>
                    <p className={`font-editorial text-2xl font-bold mt-0.5 ${theme.valueClass}`}>
                      {donation.donorName}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className={`${theme.labelClass} block`}>Pass / Member ID:</span>
                      <span className={`font-mono font-bold ${theme.idClass}`}>PASS-{donation.donationId}</span>
                    </div>
                    <div>
                      <span className={`${theme.labelClass} block`}>Contribution:</span>
                      <span className={`font-bold ${theme.valueClass}`}>{formatINR(donation.amountPaise / 100)}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className={`${theme.labelClass} block`}>Issued Date:</span>
                      <span className={`font-bold ${theme.valueClass}`}>{issuedStr}</span>
                    </div>
                    <div>
                      <span className={`${theme.labelClass} block`}>Valid Until:</span>
                      <span className={`font-bold ${theme.validClass}`}>{validStr}</span>
                    </div>
                  </div>
                </div>

                {/* QR Code */}
                <div className={`flex flex-col items-center justify-center p-3 rounded-xl shrink-0 ${theme.qrBox}`}>
                  <QRCodeSVG value={passVerifyUrl} size={110} level="M" />
                  <span className={`text-[10px] font-bold uppercase tracking-wider mt-2 text-center ${theme.qrLabel}`}>
                    Ashram Entry QR
                  </span>
                </div>
              </div>

              {/* Devotee Privileges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className={`space-y-1.5 p-3.5 rounded-xl ${theme.privCard}`}>
                  <p className={`font-bold uppercase tracking-wider flex items-center gap-1.5 ${theme.labelClass}`}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2F5A43]" />
                    <span>Included Seva Privileges</span>
                  </p>
                  <ul className={`text-xs space-y-1 pt-1 list-disc list-inside ${theme.privText}`}>
                    <li>Annual Spiritual Gathering Priority Entry</li>
                    <li>Direct Ashram Seva Participation</li>
                    <li>Special Ashram Prasad & Blessings</li>
                    <li>Monthly Spiritual Publications</li>
                  </ul>
                </div>

                <div className={`space-y-1.5 p-3.5 rounded-xl ${theme.privCard}`}>
                  <p className={`font-bold uppercase tracking-wider flex items-center gap-1.5 ${theme.labelClass}`}>
                    <MapPin className="w-3.5 h-3.5 text-[#E86F1D]" />
                    <span>Ashram & Trust Central Office</span>
                  </p>
                  <p className={`font-bold text-xs mt-1 ${theme.valueClass}`}>
                    Namo Bhagwate Vasudevaya Trust
                  </p>
                  <p className="text-[#6B5B4E] leading-relaxed text-[11px] mt-0.5">
                    DLF Phase 2, Gurugram, Haryana 122008
                  </p>
                  <p className="text-[#6B5B4E] text-[11px] pt-1">
                    Helpline: <span className="font-bold text-[#2B201A]">+91 88606 65000</span>
                  </p>
                </div>
              </div>

              {/* Instructions */}
              <div className="bg-[#FFF9F2] p-4 rounded-xl border border-[#E7D8C8] text-xs text-[#2B201A]/80 space-y-1">
                <p className="font-bold text-[#B8893E] uppercase tracking-wider">
                  Devotee Guidelines:
                </p>
                <p className="leading-relaxed">
                  Please show this digital pass on your smartphone or carry a printed copy for direct entry at all annual gatherings, ashram satsangs, and seva centers.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-[#FBF2E7] px-6 py-3 border-t border-[#E7D8C8] text-center text-[11px] text-[#6B5B4E]">
              Official Digital Pass • Namo Bhagwate Vasudevaya Trust (Regd. Public Charitable Trust)
            </div>
          </div>
        </div>
      </section>
    );
  }

  // If general donation without event
  if (category.kind !== "event") {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center bg-white p-8 rounded-2xl border border-[#E7D8C8] shadow-sm space-y-4">
          <FileX2 className="w-12 h-12 text-[#B8893E] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold text-[#2B201A]">No Entry Pass for General Donation</h1>
          <p className="text-sm text-[#2B201A]/70">
            This contribution is a general donation. You have an official Donation Certificate available.
          </p>
          <Link href={`/certificate/${donation.donationId}?k=${effectiveKey}`} className="btn-primary inline-flex">
            View Donation Certificate
          </Link>
        </div>
      </div>
    );
  }

  // Event Pass
  const event = category.event;
  const eventName = event.title;
  const eventRedirectUrl = `${publicBaseUrl()}/?event=${encodeURIComponent(event.slug)}#events`;
  const pdfDownloadUrl = `/api/pass/${donation.donationId}?k=${effectiveKey}`;

  const eventDateStr = event?.startDate
    ? new Date(event.startDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(donation.verifiedAt ?? new Date());

  return (
    <section className="section-py bg-[#FFF9F2] min-h-screen py-10">
      <div className="max-w-2xl mx-auto px-4 space-y-6">
        {/* Pass Actions Top */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-[#E7D8C8] shadow-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2F5A43]/10 text-[#2F5A43] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verified & Approved</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={eventRedirectUrl}
              className="btn-outline text-xs py-2 px-3.5"
            >
              View Event Details
            </Link>
            <a
              href={pdfDownloadUrl}
              download
              className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-2 shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF Pass</span>
            </a>
          </div>
        </div>

        {/* The Digital Pass Card */}
        <div className="bg-[#FFFDF8] rounded-3xl border-2 border-[#B8893E] shadow-xl overflow-hidden relative">
          {/* Header Banner */}
          <div className="bg-[#2B201A] text-white p-6 sm:p-7 text-center relative overflow-hidden border-b-2 border-[#B8893E]">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#B8893E] mb-1">
              NAMO BHAGWATE VASUDEVAYA TRUST
            </p>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-wide">
              OFFICIAL EVENT ENTRY PASS
            </h1>
            <p className="text-xs text-[#E7D8C8] font-serif mt-1">
              सत्संग एवं कथा प्रवेश पत्र
            </p>
          </div>

          {/* Pass Body */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* Event Title */}
            <div className="text-center space-y-1 pb-4 border-b border-[#E7D8C8]">
              <span className="inline-block px-3 py-1 bg-[#E86F1D] text-white text-xs font-bold rounded-md uppercase tracking-wider mb-2">
                {eventName}
              </span>
              {event?.titleHi && (
                <p className="text-base font-semibold text-[#B8893E]">
                  {event.titleHi}
                </p>
              )}
            </div>

            {/* Devotee Info & QR Code */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-center bg-[#FBF2E7] p-5 rounded-2xl border border-[#E7D8C8]">
              <div className="sm:col-span-2 space-y-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B5B4E]">
                    Pass Holder / Devotee
                  </p>
                  <p className="font-editorial text-2xl font-bold text-[#2B201A] mt-0.5">
                    {donation.donorName}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-[#2B201A]">
                  <div>
                    <span className="text-[#6B5B4E] block">Pass ID:</span>
                    <span className="font-mono font-bold text-[#2F5A43]">PASS-{donation.donationId}</span>
                  </div>
                  <div>
                    <span className="text-[#6B5B4E] block">Contribution:</span>
                    <span className="font-bold">{formatINR(donation.amountPaise / 100)}</span>
                  </div>
                </div>
              </div>

              {/* QR Code */}
              <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl border border-[#E7D8C8] shrink-0">
                <QRCodeSVG value={eventRedirectUrl} size={110} level="M" />
                <span className="text-[10px] font-bold text-[#6B5B4E] uppercase tracking-wider mt-2">
                  Scan for Event Details
                </span>
              </div>
            </div>

            {/* Schedule & Venue Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1 p-3.5 bg-white rounded-xl border border-[#E7D8C8]">
                <p className="font-bold text-[#6B5B4E] uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#E86F1D]" />
                  <span>Date & Duration</span>
                </p>
                <p className="font-bold text-[#2B201A] text-sm mt-1">{eventDateStr}</p>
                <p className="text-[#6B5B4E] flex items-center gap-1 mt-1">
                  <Clock className="w-3 h-3 text-[#B8893E]" />
                  <span>{event?.timeText || "4:00 PM – 7:30 PM IST Daily"}</span>
                </p>
              </div>

              <div className="space-y-1 p-3.5 bg-white rounded-xl border border-[#E7D8C8]">
                <p className="font-bold text-[#6B5B4E] uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2F5A43]" />
                  <span>Ashram Venue</span>
                </p>
                <p className="font-bold text-[#2B201A] text-sm mt-1">
                  {event?.location || "Trust Ashram & Satsang Kendra"}
                </p>
                <p className="text-[#6B5B4E] leading-relaxed mt-1">
                  {event?.address || "Gurugram Ashram, Sector 48, Haryana"}
                </p>
              </div>
            </div>

            {/* Gate Instructions */}
            <div className="bg-[#FFF9F2] p-4 rounded-xl border border-[#E7D8C8] text-xs text-[#2B201A]/80 space-y-1.5">
              <p className="font-bold text-[#B8893E] uppercase tracking-wider">
                Important Entry Instructions:
              </p>
              <ul className="list-disc list-inside space-y-1">
                <li>Please present this digital pass or downloaded PDF at the ashram entry gate.</li>
                <li>Pass entitles seating in the discourse hall and Mahaprasad coupon.</li>
                {event?.contactPhone && (
                  <li>
                    Helpline for travel and accommodation queries:{" "}
                    <a href={`tel:${event.contactPhone}`} className="font-bold text-[#E86F1D] underline">
                      {event.contactPhone}
                    </a>
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Footer note */}
          <div className="bg-[#FBF2E7] px-6 py-3 border-t border-[#E7D8C8] text-center text-[11px] text-[#6B5B4E]">
            Non-transferable digital pass issued under Namo Bhagwate Vasudevaya Trust (Regd.)
          </div>
        </div>
      </div>
    </section>
  );
}
