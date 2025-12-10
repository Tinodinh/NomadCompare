import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SelectedCitiesProvider } from "@/context/SelectedCitiesContext";
import Home from "@/pages/home";
import Compare from "@/pages/compare";
import CityDetail from "@/pages/city-detail";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/compare" component={Compare} />
      <Route path="/city/:id" component={CityDetail} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SelectedCitiesProvider>
          <Toaster />
          <Router />
        </SelectedCitiesProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
