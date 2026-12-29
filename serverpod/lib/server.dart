import 'dart:io';

import 'package:serverpod/serverpod.dart' show SpaRoute;

import 'src/dispatch_route.dart';
import 'src/generated/serverpod.dart';

Future<void> run(List<String> args) async {
  final pod = Serverpod(args);
  pod.webServer.addRoute(DispatchRoute(), '/dispatch');
  pod.webServer.addRoute(
    SpaRoute(Directory('web/app'), fallback: File('web/app/index.html')),
  );
  await pod.start();
}
