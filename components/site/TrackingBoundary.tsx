"use client";

import { Component, type ReactNode } from "react";

// A blocked measurement API must not unmount the page or the other tracker.
export class TrackingBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}
