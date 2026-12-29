import 'dart:io';

import 'src/dispatch_route.dart';
import 'src/generated/serverpod.dart';

Future<void> run(List<String> args) async {
  final pod = Serverpod(args);
  pod.webServer.addRoute(DispatchRoute(), '/dispatch');
  pod.webServer.addRoute(
    SpaRoute(Directory('web/warmroute'), fallback: File('web/warmroute/index.html')),
  );
  await pod.start();
}
