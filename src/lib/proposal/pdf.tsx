import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";
import type { ProposalSnapshot } from "./types";
import { CUSTOMER_VISIBLE_SECTIONS } from "./types";

Font.registerHyphenationCallback((word) => [word]);

const colors = {
  bg: "#0B0B0B",
  card: "#141414",
  text: "#F5F5F4",
  muted: "#A8A29E",
  line: "#292524",
  accent: "#E7E5E4",
};

const styles = StyleSheet.create({
  page: {
    backgroundColor: colors.bg,
    color: colors.text,
    paddingTop: 48,
    paddingBottom: 56,
    paddingHorizontal: 48,
    fontFamily: "Times-Roman",
    fontSize: 11,
    lineHeight: 1.45,
  },
  coverPage: {
    backgroundColor: colors.bg,
    color: colors.text,
    padding: 56,
    fontFamily: "Times-Roman",
  },
  brand: {
    fontSize: 14,
    letterSpacing: 3,
    textTransform: "uppercase",
    color: colors.muted,
    marginBottom: 48,
  },
  coverTitle: {
    fontSize: 34,
    marginBottom: 12,
  },
  coverSubtitle: {
    fontSize: 16,
    color: colors.muted,
    marginBottom: 36,
  },
  coverMeta: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 8,
  },
  h1: {
    fontSize: 22,
    marginBottom: 16,
  },
  h2: {
    fontSize: 16,
    marginTop: 18,
    marginBottom: 8,
  },
  p: {
    marginBottom: 8,
    color: colors.text,
  },
  muted: {
    color: colors.muted,
  },
  bullet: {
    marginBottom: 4,
    paddingLeft: 8,
  },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 48,
    right: 48,
    fontSize: 9,
    color: colors.muted,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  tocItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingBottom: 6,
  },
  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
});

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-EU", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ProposalPdfDocument({
  proposal,
}: {
  proposal: ProposalSnapshot;
}) {
  const visible = proposal.sections.filter((section) =>
    CUSTOMER_VISIBLE_SECTIONS.includes(section.key),
  );

  return (
    <Document
      title={proposal.title}
      author="N0RO"
      subject={`Fixed-price proposal for ${proposal.startupName}`}
    >
      <Page size="A4" style={styles.coverPage}>
        <Text style={styles.brand}>N0RO</Text>
        <Text style={styles.coverTitle}>Software Proposal</Text>
        <Text style={styles.coverSubtitle}>{proposal.startupName}</Text>
        <Text style={styles.coverMeta}>{proposal.title}</Text>
        <Text style={styles.coverMeta}>
          Version {proposal.currentVersion}
        </Text>
        <Text style={styles.coverMeta}>
          Fixed price {money(proposal.pricing.total, proposal.pricing.currency)}
        </Text>
        <Text style={styles.coverMeta}>
          Deposit {money(proposal.pricing.depositAmount, proposal.pricing.currency)}
        </Text>
        <View style={{ marginTop: 64 }}>
          <Text style={styles.muted}>From idea to product. We deliver.</Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={styles.h1}>Contents</Text>
        {visible.map((section, index) => (
          <View key={section.key} style={styles.tocItem}>
            <Text>
              {String(index + 1).padStart(2, "0")}  {section.title}
            </Text>
            <Text style={styles.muted}>{index + 3}</Text>
          </View>
        ))}
        <View style={styles.footer} fixed>
          <Text>N0RO Confidential</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>

      {visible.map((section) => (
        <Page key={section.key} size="A4" style={styles.page}>
          <Text style={styles.h1}>{section.title}</Text>
          {section.content.headline ? (
            <Text style={{ fontSize: 20, marginBottom: 12 }}>
              {section.content.headline}
            </Text>
          ) : null}
          {section.content.paragraphs?.map((paragraph) => (
            <Text key={paragraph} style={styles.p}>
              {paragraph}
            </Text>
          ))}
          {section.content.bullets?.map((item) => (
            <Text key={item} style={styles.bullet}>
              • {item}
            </Text>
          ))}
          {section.content.groups?.map((group) => (
            <View key={group.title}>
              <Text style={styles.h2}>{group.title}</Text>
              {group.items.map((item) => (
                <Text key={item} style={styles.bullet}>
                  • {item}
                </Text>
              ))}
            </View>
          ))}
          {section.content.table?.map((row) => (
            <View key={row.label} style={styles.metricRow}>
              <Text>{row.label}</Text>
              <Text style={styles.muted}>{row.value}</Text>
            </View>
          ))}
          {section.content.metrics?.map((row) => (
            <View key={row.label} style={styles.metricRow}>
              <Text>{row.label}</Text>
              <Text>{row.value}</Text>
            </View>
          ))}
          {section.key === "fixed_price" ? (
            <View style={{ marginTop: 16 }}>
              <Text style={styles.h2}>Commercial terms</Text>
              <Text style={styles.p}>
                Subtotal {money(proposal.pricing.subtotal, proposal.pricing.currency)}
              </Text>
              <Text style={styles.p}>
                Tax {money(proposal.pricing.taxAmount, proposal.pricing.currency)}
              </Text>
              <Text style={styles.p}>
                Deposit {money(proposal.pricing.depositAmount, proposal.pricing.currency)}
              </Text>
              <Text style={styles.p}>
                Remaining {money(proposal.pricing.remainingBalance, proposal.pricing.currency)}
              </Text>
            </View>
          ) : null}
          <View style={styles.footer} fixed>
            <Text>
              {proposal.startupName} · V{proposal.currentVersion}
            </Text>
            <Text
              render={({ pageNumber, totalPages }) =>
                `${pageNumber} / ${totalPages}`
              }
            />
          </View>
        </Page>
      ))}
    </Document>
  );
}
